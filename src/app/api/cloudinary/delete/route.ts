import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { deleteCloudinaryAsset, isCloudinaryConfigured } from "@/lib/cloudinary";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json({ ok: false, error: "Cloudinary not configured." }, { status: 503 });
  }

  const body = (await req.json().catch(() => ({}))) as { publicId?: string };
  const publicId = String(body.publicId ?? "").trim();
  if (!publicId || !publicId.startsWith(`utilitysense/${authUser.id}/`)) {
    return NextResponse.json({ ok: false, error: "Valid owned publicId is required." }, { status: 400 });
  }

  const deleted = await deleteCloudinaryAsset(publicId);
  return NextResponse.json({ ok: deleted });
}
