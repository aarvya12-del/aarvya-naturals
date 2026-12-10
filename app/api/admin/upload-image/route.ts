export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { ADMIN_EMAILS } from "@/config/admin";

// Admin image uploads. Photos are shrunk in the browser first
// (lib/uploadProductImage.ts), then stored in Firestore's `siteImages`
// collection and served from /site-images/<id>. This needs no extra
// Firebase service or billing plan. Only the admin account can upload.

const MAX_BYTES = 900 * 1024; // a Firestore document must stay under 1 MiB

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!idToken) {
      return NextResponse.json({ success: false, message: "Not authenticated" }, { status: 401 });
    }

    let email: string | undefined;
    try {
      email = (await verifyFirebaseIdToken(idToken)).email;
    } catch {
      return NextResponse.json(
        { success: false, message: "Your session expired. Please log in again." },
        { status: 401 }
      );
    }
    if (!email || !ADMIN_EMAILS.includes(email)) {
      return NextResponse.json({ success: false, message: "Not authorized" }, { status: 403 });
    }

    const form = await req.formData();
    const file = form.get("file");
    const folder = String(form.get("folder") || "products");
    const nameHint = String(form.get("name") || "image");

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, message: "No image received" }, { status: 400 });
    }
    if (!["products", "banners", "categories"].includes(folder)) {
      return NextResponse.json({ success: false, message: "Unknown folder" }, { status: 400 });
    }
    if (file.type !== "image/jpeg") {
      return NextResponse.json({ success: false, message: "Only JPEG images are accepted" }, { status: 400 });
    }

    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_BYTES) {
      return NextResponse.json(
        { success: false, message: "That image is too large even after shrinking. Try a smaller photo." },
        { status: 400 }
      );
    }

    // Real JPEG files start with FF D8 — don't store anything else.
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return NextResponse.json({ success: false, message: "That file isn't a valid image" }, { status: 400 });
    }

    const safe = nameHint.replace(/[^a-z0-9-]/gi, "").toLowerCase().slice(0, 40) || folder;
    const id = `${safe}-${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;

    await adminDbOnly.collection("siteImages").doc(id).set({
      data: bytes,
      contentType: "image/jpeg",
      folder,
      size: bytes.length,
      createdAt: Date.now(),
      createdBy: email,
    });

    return NextResponse.json({ success: true, url: `/site-images/${id}` });
  } catch (error) {
    console.error("upload-image failed:", error);
    return NextResponse.json(
      { success: false, message: "Upload failed. Please try again." },
      { status: 500 }
    );
  }
}
