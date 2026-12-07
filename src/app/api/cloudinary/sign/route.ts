import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth";
import { createSignedCloudinaryUpload, isCloudinaryConfigured } from "@/lib/cloudinary";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const authUser = await getAuthenticatedUser(req);
  if (!authUser) {
    return NextResponse.json({ ok: false, error: "Authentication required." }, { status: 401 });
  }

  if (!isCloudinaryConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        configured: false,
        error: "Cloudinary credentials are not configured."
      },
      { status: 503 }
    );
  }

  const safeFolder = `utilitysense/${authUser.id}`;

  const signed = createSignedCloudinaryUpload(safeFolder);
  return NextResponse.json({ ok: true, ...signed });
}
