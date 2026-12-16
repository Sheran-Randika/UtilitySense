import nodemailer from "nodemailer";
import { SITE_URL } from "@/lib/site";

function cleanEnv(value: string | undefined): string {
  return String(value ?? "")
    .trim()
    .replace(/^["']|["']$/g, "");
}

function getSmtpConfig() {
  const host = cleanEnv(process.env.EMAIL_SERVER_HOST);
  const portRaw = cleanEnv(process.env.EMAIL_SERVER_PORT || "465");
  const port = Number(portRaw);
  const user = cleanEnv(process.env.EMAIL_USER);
  const pass = cleanEnv(process.env.EMAIL_PASS);
  const from = cleanEnv(process.env.EMAIL_FROM) || (user ? `UtilitySense <${user}>` : "");
  const inquiryTo = cleanEnv(process.env.INQUIRY_TO_EMAIL) || user;

  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    user,
    pass,
    from,
    inquiryTo
  };
}

export function isEmailConfigured(): boolean {
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.port && cfg.user && cfg.pass);
}

export function getInquiryRecipientEmail(): string {
  return getSmtpConfig().inquiryTo;
}

export function getAppBaseUrl(req?: {
  nextUrl?: { origin?: string };
  headers?: { get(name: string): string | null };
}): string {
  const explicit = cleanEnv(process.env.NEXT_PUBLIC_APP_URL);
  if (explicit) return explicit.replace(/\/+$/, "");

  // In production, links in emails always use the configured public URL, never request headers,
  // so a forged Host header can't make a verification email point somewhere else.
  if (process.env.VERCEL_ENV === "production") return SITE_URL;

  const origin = req?.nextUrl?.origin;
  if (origin && origin !== "null") return origin.replace(/\/+$/, "");

  const forwardedHost = req?.headers?.get("x-forwarded-host") || req?.headers?.get("host");
  const forwardedProto = req?.headers?.get("x-forwarded-proto") || "https";
  if (forwardedHost) return `${forwardedProto}://${forwardedHost}`;

  const vercelUrl = cleanEnv(process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL);
  if (vercelUrl) {
    return vercelUrl.startsWith("http") ? vercelUrl.replace(/\/+$/, "") : `https://${vercelUrl}`;
  }

  return "http://localhost:3000";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function createTransporter() {
  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    throw new Error("SMTP email server is not configured.");
  }
  return {
    cfg,
    transporter: nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.port === 465,
      auth: {
        user: cfg.user,
        pass: cfg.pass
      }
    })
  };
}

export async function verifyEmailTransport(): Promise<{ ok: boolean; error?: string }> {
  if (!isEmailConfigured()) {
    return { ok: false, error: "SMTP credentials not configured." };
  }
  try {
    const { transporter } = createTransporter();
    await transporter.verify();
    return { ok: true };
  } catch (err) {
    console.error("[mailer] SMTP verify failed:", err);
    return { ok: false, error: err instanceof Error ? err.message : "SMTP verify failed" };
  }
}

export async function sendVerificationEmail(params: {
  to: string;
  displayName: string;
  code: string;
  verifyUrl: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  if (!isEmailConfigured()) {
    return { ok: false, error: "SMTP email server is not configured." };
  }

  const { to, displayName, code, verifyUrl } = params;
  const { cfg, transporter } = createTransporter();
  const safeName = escapeHtml(displayName || "there");
  const safeCode = escapeHtml(code);
  const safeUrl = escapeHtml(verifyUrl);

  const subject = `${code} is your UtilitySense verification code`;
  const text = [
    `Hi ${displayName || "there"},`,
    "",
    "Welcome to UtilitySense - Smart Home Utility Manager.",
    `Your 6-digit email verification code is: ${code}`,
    "",
    "Or click this link to verify your account immediately (expires in 30 minutes):",
    verifyUrl,
    "",
    "If you did not create a UtilitySense account, you can safely ignore this email."
  ].join("\n");

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:32px 16px; color:#0f172a;">
    <div style="max-width:520px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
      <div style="background:linear-gradient(135deg,#047857,#059669); padding:24px; color:#ffffff;">
        <h1 style="margin:0; font-size:20px; font-weight:700;">Verify your UtilitySense email</h1>
        <p style="margin:6px 0 0; font-size:13px; opacity:0.92;">Smart Home Electricity &amp; Water Intelligence</p>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 12px; font-size:15px;">Hi <strong>${safeName}</strong>,</p>
        <p style="margin:0 0 18px; font-size:14px; line-height:1.55; color:#334155;">
          Enter the 6-digit verification code below to confirm your email address and activate your UtilitySense account:
        </p>
        <div style="background:#ecfdf5; border:1px solid #a7f3d0; border-radius:12px; padding:16px; text-align:center; margin-bottom:20px;">
          <span style="font-size:30px; font-weight:800; letter-spacing:8px; color:#047857; font-family:ui-monospace,SFMono-Regular,Menlo,monospace;">
            ${safeCode}
          </span>
        </div>
        <div style="text-align:center; margin-bottom:20px;">
          <a href="${safeUrl}" style="display:inline-block; background:#059669; color:#ffffff; text-decoration:none; font-weight:600; font-size:14px; padding:12px 24px; border-radius:10px;">
            Verify Email Address
          </a>
        </div>
        <p style="margin:0 0 8px; font-size:12px; color:#64748b;">
          Or copy and open this link in your browser (expires in 30 minutes):
        </p>
        <p style="margin:0 0 16px; font-size:12px; word-break:break-all; color:#0284c7;">
          <a href="${safeUrl}" style="color:#0284c7;">${safeUrl}</a>
        </p>
        <hr style="border:none; border-top:1px solid #e2e8f0; margin:18px 0;" />
        <p style="margin:0; font-size:11px; color:#94a3b8;">
          If you did not sign up for UtilitySense, please ignore this email.
        </p>
      </div>
    </div>
  </div>`;

  try {
    const info = await transporter.sendMail({
      from: cfg.from,
      to,
      subject,
      text,
      html
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.error("[mailer] Failed to send verification email:", err);
    return { ok: false, error: err instanceof Error ? err.message : "Failed to send verification email" };
  }
}

export async function sendInquiryNotificationEmail(params: {
  inquiryId: string;
  name: string;
  contact?: string | null;
  propertyType: string;
  topic: string;
  message: string;
  createdAt: string;
}): Promise<{ ok: boolean; messageId?: string; error?: string }> {
  if (!isEmailConfigured()) {
    return { ok: false, error: "SMTP email server is not configured." };
  }

  const { cfg, transporter } = createTransporter();
  if (!cfg.inquiryTo) {
    return { ok: false, error: "INQUIRY_TO_EMAIL is not configured." };
  }

  const { inquiryId, name, contact, propertyType, topic, message, createdAt } = params;
  const replyTo =
    contact && contact.includes("@") && !contact.includes("\n") && !contact.includes("\r")
      ? contact.trim()
      : undefined;

  const safeTopic = topic.replace(/[\r\n]+/g, " ").trim();
  const safeSenderName = name.replace(/[\r\n]+/g, " ").trim();
  const subject = `[UtilitySense Inquiry] ${safeTopic} - ${safeSenderName}`;
  const text = [
    "New customer inquiry received on UtilitySense",
    "",
    `Inquiry ID: ${inquiryId}`,
    `Name: ${name}`,
    `Contact: ${contact || "Not provided"}`,
    `Property Type: ${propertyType}`,
    `Topic: ${topic}`,
    `Submitted At: ${createdAt}`,
    "",
    "Message:",
    message
  ].join("\n");

  const html = `
  <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f8fafc; padding:24px 16px; color:#0f172a;">
    <div style="max-width:560px; margin:0 auto; background:#ffffff; border:1px solid #e2e8f0; border-radius:16px; overflow:hidden;">
      <div style="background:#0f172a; padding:20px 24px; color:#ffffff;">
        <h1 style="margin:0; font-size:18px; font-weight:700;">New UtilitySense Customer Inquiry</h1>
        <p style="margin:4px 0 0; font-size:12px; color:#94a3b8;">Inquiry ID: ${escapeHtml(inquiryId)}</p>
      </div>
      <div style="padding:20px 24px; font-size:14px; line-height:1.55;">
        <table style="width:100%; border-collapse:collapse; margin-bottom:16px;">
          <tr><td style="padding:6px 0; color:#64748b; width:130px;">Customer Name</td><td style="padding:6px 0; font-weight:600;">${escapeHtml(name)}</td></tr>
          <tr><td style="padding:6px 0; color:#64748b;">Contact</td><td style="padding:6px 0;">${escapeHtml(contact || "Not provided")}</td></tr>
          <tr><td style="padding:6px 0; color:#64748b;">Property Type</td><td style="padding:6px 0;">${escapeHtml(propertyType)}</td></tr>
          <tr><td style="padding:6px 0; color:#64748b;">Topic</td><td style="padding:6px 0;"><strong>${escapeHtml(topic)}</strong></td></tr>
          <tr><td style="padding:6px 0; color:#64748b;">Submitted At</td><td style="padding:6px 0;">${escapeHtml(createdAt)}</td></tr>
        </table>
        <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:14px;">
          <p style="margin:0 0 6px; font-size:12px; font-weight:600; color:#475569; text-transform:uppercase;">Message</p>
          <p style="margin:0; white-space:pre-wrap; color:#0f172a;">${escapeHtml(message)}</p>
        </div>
      </div>
    </div>
  </div>`;

  try {
    const info = await transporter.sendMail({
      from: cfg.from,
      to: cfg.inquiryTo,
      replyTo,
      subject,
      text,
      html
    });
    return { ok: true, messageId: info.messageId };
  } catch (err) {
    console.error("[mailer] Failed to send inquiry email:", err);
    return { ok: false, error: err instanceof Error ? err.message : "Failed to send inquiry email" };
  }
}
