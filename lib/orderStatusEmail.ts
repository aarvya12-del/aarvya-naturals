import { sendOrderStatusUpdateEmail, type EmailableOrderStatus } from "@/lib/notifications";

// "Courier Out for Delivery" (courier path) and "Out for Delivery"
// (Aarvya's own local hand-delivery path) are two different internal
// orderStatus values for the same thing from the customer's point of
// view — see app/orders/page.tsx's LOCAL_STEPS vs COURIER_STEPS.
// Both should trigger the same "Out for Delivery" email.
const EMAILABLE_STATUS_MAP: Record<string, EmailableOrderStatus | undefined> = {
  Shipped: "Shipped",
  "Out for Delivery": "Out for Delivery",
  "Courier Out for Delivery": "Out for Delivery",
  Delivered: "Delivered",
  Cancelled: "Cancelled",
  RTO: "RTO",
};

type MinimalOrder = {
  customer?: { name?: string; email?: string };
  emailedStatuses?: string[];
  tracking?: { courier?: string; trackingNumber?: string; trackingUrl?: string } | null;
};

/**
 * Sends the customer a status-update email if, and only if, this
 * exact status hasn't already been emailed for this order — so a
 * re-saved tracking form, a retried webhook, or an admin re-clicking
 * the same status never sends a duplicate email. Never throws — an
 * email failure should never block the status update itself.
 *
 * Returns the Firestore field(s) the caller should merge into its
 * own update, recording that this status has now been emailed.
 */
export async function maybeSendStatusEmail(
  order: MinimalOrder,
  orderId: string,
  newOrderStatus: string | undefined
): Promise<Record<string, unknown>> {
  if (!newOrderStatus) return {};

  const emailableStatus = EMAILABLE_STATUS_MAP[newOrderStatus];
  if (!emailableStatus) return {};

  const alreadySent = (order.emailedStatuses ?? []).includes(emailableStatus);
  if (alreadySent) return {};

  if (!order.customer?.email) return {};

  try {
    await sendOrderStatusUpdateEmail({
      customerName: order.customer.name || "there",
      customerEmail: order.customer.email,
      orderId,
      status: emailableStatus,
      tracking: order.tracking ?? undefined,
    });
  } catch (err) {
    console.error(`Failed to send ${emailableStatus} email for order ${orderId}:`, err);
    return {};
  }

  return {
    emailedStatuses: [...(order.emailedStatuses ?? []), emailableStatus],
  };
}
