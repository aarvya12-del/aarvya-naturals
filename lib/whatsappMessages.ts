import { BUSINESS } from "@/config/business";

/**
 * Free "tap to send" WhatsApp updates.
 *
 * Nothing here sends a message by itself. It builds a wa.me link with
 * the customer's number and a ready-written message, and the admin
 * taps Send inside WhatsApp. No WhatsApp Business API, no per-message
 * cost, and no risk to the business number.
 */

export type WhatsAppMessageKind =
  | "confirmed"
  | "packed"
  | "shipped"
  | "outForDelivery"
  | "delivered"
  | "cancelled"
  | "rto"
  | "refunded";

export const WHATSAPP_MESSAGE_LABELS: Record<WhatsAppMessageKind, string> = {
  confirmed: "Order confirmed",
  packed: "Packed",
  shipped: "Shipped (with tracking)",
  outForDelivery: "Out for delivery",
  delivered: "Delivered + review request",
  cancelled: "Cancelled",
  rto: "Returned to us (RTO)",
  refunded: "Refund processed",
};

export type WhatsAppOrder = {
  id: string;
  customer?: { name?: string; mobile?: string };
  grandTotal?: number;
  products?: { name?: string; variant?: string; quantity?: number }[];
  deliveryMethod?: "Courier" | "Aarvya Delivery";
  tracking?: {
    courier?: string;
    trackingNumber?: string;
    trackingUrl?: string;
    dispatchDate?: string;
  } | null;
  refundAmount?: number;
};

/** Same short order number the customer sees on their Orders page. */
export function shortOrderNumber(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

/**
 * Turns whatever was typed at checkout ("063746 26691", "+91-63746…",
 * "6374626691") into the digits-only "91XXXXXXXXXX" form wa.me needs.
 * Returns null if it isn't a valid Indian mobile number, so the UI can
 * say so instead of opening a chat with the wrong person.
 */
export function toWhatsAppNumber(mobile: string | undefined | null): string | null {
  if (!mobile) return null;
  let digits = mobile.replace(/\D/g, "");

  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);

  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  return `91${digits}`;
}

export function buildWhatsAppLink(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}

/** Picks the message that matches the order's current status. */
export function defaultKindForStatus(orderStatus: string | undefined): WhatsAppMessageKind {
  switch (orderStatus) {
    case "Packed":
    case "Preparing":
      return "packed";
    case "Shipped":
    case "In Transit":
      return "shipped";
    case "Out for Delivery":
    case "Courier Out for Delivery":
      return "outForDelivery";
    case "Delivered":
      return "delivered";
    case "Cancelled":
      return "cancelled";
    case "RTO":
      return "rto";
    default:
      return "confirmed";
  }
}

function formatDate(isoDate: string | undefined): string | null {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function itemSummary(order: WhatsAppOrder): string {
  const items = order.products ?? [];
  if (items.length === 0) return "";
  const lines = items
    .slice(0, 5)
    .map((p) => `• ${p.name ?? "Item"}${p.variant ? ` (${p.variant})` : ""} × ${p.quantity ?? 1}`);
  if (items.length > 5) lines.push(`• +${items.length - 5} more`);
  return lines.join("\n");
}

export function buildWhatsAppMessage(kind: WhatsAppMessageKind, order: WhatsAppOrder): string {
  const firstName = (order.customer?.name ?? "").trim().split(/\s+/)[0] || "there";
  const orderNo = `#${shortOrderNumber(order.id)}`;
  const ordersPage = `${BUSINESS.website}/orders`;
  const sign = `– Team ${BUSINESS.name} 🌿`;
  const t = order.tracking ?? {};

  switch (kind) {
    case "confirmed": {
      const items = itemSummary(order);
      return [
        `Hi ${firstName}! 🙏`,
        ``,
        `Thank you for ordering from ${BUSINESS.name}. Your order ${orderNo} is confirmed${
          order.grandTotal ? ` (₹${order.grandTotal})` : ""
        }.`,
        ...(items ? [``, items] : []),
        ``,
        `We'll message you again once it's shipped.`,
        ``,
        sign,
      ].join("\n");
    }

    case "packed":
      return [
        `Hi ${firstName}! 📦`,
        ``,
        `Your order ${orderNo} is packed and will be dispatched soon. We'll share the tracking details once it's handed to the courier.`,
        ``,
        sign,
      ].join("\n");

    case "shipped": {
      const dispatched = formatDate(t.dispatchDate);
      const lines = [
        `Hi ${firstName}! 🚚`,
        ``,
        `Your order ${orderNo} has been shipped${dispatched ? ` on ${dispatched}` : ""}.`,
        ``,
      ];
      if (t.courier) lines.push(`Courier: ${t.courier}`);
      if (t.trackingNumber) lines.push(`Tracking no: ${t.trackingNumber}`);
      if (t.trackingUrl) lines.push(`Track here: ${t.trackingUrl}`);
      if (!t.courier && !t.trackingNumber) {
        lines.push(`(Tracking details will follow shortly.)`);
      }
      lines.push(``, `You can also see your order status at ${ordersPage}`, ``, sign);
      return lines.join("\n");
    }

    case "outForDelivery":
      return order.deliveryMethod === "Aarvya Delivery"
        ? [
            `Hi ${firstName}! 🛵`,
            ``,
            `Your order ${orderNo} is on the way — we're delivering it to you ourselves today. You can see our live location here: ${BUSINESS.website}/orders/${order.id}/track`,
            ``,
            sign,
          ].join("\n")
        : [
            `Hi ${firstName}! 🛵`,
            ``,
            `Your order ${orderNo} is out for delivery today${
              t.courier ? ` with ${t.courier}` : ""
            }. Please keep your phone handy for the delivery person's call.`,
            ``,
            sign,
          ].join("\n");

    case "delivered":
      return [
        `Hi ${firstName}! ✅`,
        ``,
        `Your order ${orderNo} has been delivered. We hope you enjoy it!`,
        ``,
        `If you have a minute, we'd love your review — it really helps a small business like ours: ${BUSINESS.website}/review`,
        ``,
        `Anything wrong with the order? Just reply here and we'll sort it out.`,
        ``,
        sign,
      ].join("\n");

    case "cancelled":
      return [
        `Hi ${firstName},`,
        ``,
        `Your order ${orderNo} has been cancelled. If you paid online, the refund will be processed to your original payment method, and we'll update you once it's done.`,
        ``,
        `Sorry for the inconvenience — reply here if you have any questions.`,
        ``,
        sign,
      ].join("\n");

    case "rto":
      return [
        `Hi ${firstName},`,
        ``,
        `The courier couldn't deliver your order ${orderNo}${
          t.courier ? ` (${t.courier})` : ""
        } and it's being returned to us.`,
        ``,
        `Could you please confirm your address and a good time to reach you? We'll arrange to send it again.`,
        ``,
        sign,
      ].join("\n");

    case "refunded":
      return [
        `Hi ${firstName},`,
        ``,
        `We've processed a refund${
          order.refundAmount ? ` of ₹${order.refundAmount}` : ""
        } for your order ${orderNo}. It usually reaches your account in 5–7 working days, depending on your bank.`,
        ``,
        sign,
      ].join("\n");
  }
}
