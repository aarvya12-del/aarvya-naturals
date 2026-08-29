export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { ADMIN_EMAILS } from "@/config/admin";
import { commitReservedToShipped, type InventoryReservation } from "@/lib/inventoryAdmin";
import { getShippingProvider } from "@/lib/courierTracking";
import { maybeSendStatusEmail } from "@/lib/orderStatusEmail";

/**
 * Saving tracking info is how the admin panel marks an order
 * "Shipped" in practice (see app/admin/orders/[id]/page.tsx). This
 * mirrors /api/admin/update-order-status's Shipped handling so the
 * Reserved -> Shipped inventory transition runs exactly once,
 * whichever path the admin used.
 */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get("authorization");
    const idToken = authHeader?.replace("Bearer ", "");
    if (!idToken) {
      return NextResponse.json({ success: false, message: "Not authenticated" }, { status: 401 });
    }

    const decoded = await verifyFirebaseIdToken(idToken);
    if (!decoded.email || !ADMIN_EMAILS.includes(decoded.email)) {
      return NextResponse.json({ success: false, message: "Not authorized" }, { status: 403 });
    }

    const { orderId, tracking } = await req.json();

    if (!orderId || !tracking) {
      return NextResponse.json({ success: false, message: "Missing order or tracking info" }, { status: 400 });
    }

    const orderRef = adminDbOnly.collection("orders").doc(orderId);
    const orderSnap = await orderRef.get();

    if (!orderSnap.exists) {
      return NextResponse.json({ success: false, message: "Order not found" }, { status: 404 });
    }

    const order = orderSnap.data()!;
    const userOrderRef = adminDbOnly
      .collection("users")
      .doc(order.userId)
      .collection("orders")
      .doc(orderId);

    // Same rule as the previous client-side saveTracking(): don't
    // downgrade a Delivered order back to Shipped just because
    // tracking was re-saved.
    const newStatus = order.orderStatus === "Delivered" ? "Delivered" : "Shipped";

    const changes: Record<string, unknown> = { tracking, orderStatus: newStatus };

    if (newStatus === "Shipped" && !order.inventoryShipped) {
      const reservation: InventoryReservation = order.inventoryReservation ?? {};
      if (Object.keys(reservation).length > 0) {
        await commitReservedToShipped(reservation);
      }
      changes.inventoryShipped = true;
    }

    // The email needs the tracking info that was JUST saved (order
    // still holds the pre-save snapshot at this point), so pass a
    // merged copy rather than the stale read.
    const emailChanges = await maybeSendStatusEmail(
      { ...order, tracking },
      orderId,
      newStatus
    );
    Object.assign(changes, emailChanges);

    await Promise.all([orderRef.update(changes), userOrderRef.update(changes)]);

    // Hand this shipment off to the tracking provider, if one is
    // configured, so future status updates arrive automatically via
    // the webhook instead of needing another manual edit here. Not
    // configuring a provider yet is expected (Aarvya hasn't signed
    // up) — never let that block saving tracking manually.
    const provider = getShippingProvider();
    if (provider && tracking.courier && tracking.trackingNumber) {
      try {
        await provider.registerTracking(tracking.courier, tracking.trackingNumber);
      } catch (err) {
        console.error(`Failed to register shipment with ${provider.name}:`, err);
      }
    }

    return NextResponse.json({ success: true, orderStatus: newStatus });
  } catch (error) {
    console.error("Save-tracking error:", error);
    return NextResponse.json({ success: false, message: "Failed to save tracking" }, { status: 500 });
  }
}
