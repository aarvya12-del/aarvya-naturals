export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";

// Serves photos uploaded from the admin panel. Each upload gets a new,
// unique id and is never changed afterwards, so browsers and Vercel's
// CDN can keep it for a year — Firestore is only read the first time.
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!/^[a-z0-9-]{3,80}$/.test(id)) {
    return new NextResponse("Not found", { status: 404 });
  }

  try {
    const snap = await adminDbOnly.collection("siteImages").doc(id).get();
    const data = snap.data()?.data;

    if (!snap.exists || !data) {
      return new NextResponse("Not found", { status: 404 });
    }

    const bytes = Buffer.from(data as Uint8Array);

    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (error) {
    console.error("site-images read failed:", error);
    return new NextResponse("Error", { status: 500 });
  }
}
