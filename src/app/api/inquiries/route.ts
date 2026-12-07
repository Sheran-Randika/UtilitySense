import { NextRequest, NextResponse } from "next/server";
import { requireSuperadmin } from "@/lib/auth";
import { ensureNeonSchema } from "@/lib/neon";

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
  if (!body.name?.trim() || !body.message?.trim()) {
    return NextResponse.json({ ok: false, error: "Name and message are required." }, { status: 400 });
  }

  try {
    const pool = await ensureNeonSchema();
    const rowId = body.id || `inq_${Date.now()}`;
    const ts = body.createdAt || new Date().toISOString();
    await pool.query(
      `INSERT INTO customer_inquiries (id, name, contact, property_type, topic, message, status, updated_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, 'new', $7, $8)
       ON CONFLICT (id) DO UPDATE SET message = EXCLUDED.message, topic = EXCLUDED.topic, updated_at = EXCLUDED.updated_at`,
      [
        rowId,
        body.name.trim(),
        body.contact?.trim() || null,
        String(body.propertyType || "General"),
        String(body.topic || "General"),
        body.message.trim(),
        ts,
        ts
      ]
    );
    return NextResponse.json({ ok: true, id: rowId });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to save inquiry" },
      { status: 500 }
    );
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
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed to list inquiries" },
      { status: 500 }
    );
  }
}
