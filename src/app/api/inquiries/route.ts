import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth";
import { isEmailConfigured, sendInquiryNotificationEmail } from "@/lib/mailer";
import { ensureNeonSchema } from "@/lib/neon";
import crypto from "node:crypto";
import { clientIp, consumeRateLimits, serverError, tooManyRequests } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    id?: string;
    name?: string;
    contact?: string;
    propertyType?: string;
    topic?: string;
    message?: string;
    createdAt?: string;
  };
  const clip = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  const cleanName = clip(body.name, 120);
  const cleanMessage = clip(body.message, 4000);
  if (!cleanName || !cleanMessage) {
    return NextResponse.json({ ok: false, error: "Name and message are required." }, { status: 400 });
  }

  try {
    const pool = await ensureNeonSchema();
    const rate = await consumeRateLimits(pool, [{ key: `inquiry:ip:${clientIp(req)}`, limit: 5, windowSec: 60 * 60 }]);
    if (rate.limited) return tooManyRequests(rate.retryAfterSec);

    // IDs and timestamps are always set by the server, so a caller can never overwrite
    // someone else's inquiry by reusing its ID.
    const rowId = `inq_${crypto.randomUUID()}`;
    const ts = new Date().toISOString();
    const cleanContact = clip(body.contact, 200) || null;
    const cleanPropertyType = clip(body.propertyType, 80) || "General";
    const cleanTopic = clip(body.topic, 120) || "General";

    await pool.query(
      `INSERT INTO customer_inquiries (id, name, contact, property_type, topic, message, status, updated_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'new', $7, $8)`,
      [rowId, cleanName, cleanContact, cleanPropertyType, cleanTopic, cleanMessage, ts, ts]
    );

    let emailSent = false;
    if (isEmailConfigured()) {
      const mailRes = await sendInquiryNotificationEmail({
        inquiryId: rowId,
        name: cleanName,
        contact: cleanContact,
        propertyType: cleanPropertyType,
        topic: cleanTopic,
        message: cleanMessage,
        createdAt: ts
      });
      emailSent = mailRes.ok;
    }

    return NextResponse.json({ ok: true, id: rowId, emailSent });
  } catch (err) {
    return serverError("inquiries", err, "Failed to save inquiry");
  }
}

export async function GET(req: NextRequest) {
  const authCheck = await requireSuperadmin(req);
  if (!authCheck.ok) return authCheck.response;

  try {
    const pool = await ensureNeonSchema();
    const res = await pool.query("SELECT * FROM customer_inquiries ORDER BY created_at DESC LIMIT 100");
    return NextResponse.json({ ok: true, inquiries: res.rows });
  } catch (err) {
    return serverError("inquiries", err, "Failed to list inquiries");
  }
}
