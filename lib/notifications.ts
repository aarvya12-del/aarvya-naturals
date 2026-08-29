import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

export const EMAILS = {
  orders: "orders@aarvyanaturals.in",
  support: "support@aarvyanaturals.in",
};

type OrderEmailItem = {
  name: string;
  variant: string;
  quantity: number;
  price: number;
};

export type OrderEmailData = {
  customerName: string;
  customerEmail: string;
  customerMobile?: string;
  customerAddress?: string;
  orderId: string;
  paymentId?: string;
  total: number;
  items: OrderEmailItem[];
};

// The customer-facing statuses worth an email. Deliberately narrower
// than every internal orderStatus value — "In Transit" isn't
// included here since a courier can post several of those in a row
// and emailing every one would be spammy; it still shows in the
// in-app tracking timeline, just not by email.
export type EmailableOrderStatus =
  | "Shipped"
  | "Out for Delivery"
  | "Delivered"
  | "Cancelled"
  | "RTO";

export type OrderStatusEmailData = {
  customerName: string;
  customerEmail: string;
  orderId: string;
  status: EmailableOrderStatus;
  tracking?: {
    courier?: string;
    trackingNumber?: string;
    trackingUrl?: string;
  };
};

const STATUS_EMAIL_COPY: Record<
  EmailableOrderStatus,
  { subject: string; heading: string; body: string }
> = {
  Shipped: {
    subject: "🚚 Your Aarvya Naturals Order Has Shipped",
    heading: "Your order is on its way!",
    body: "Good news — your order has been handed over to the courier and is on its way to you.",
  },
  "Out for Delivery": {
    subject: "📦 Your Aarvya Naturals Order is Out for Delivery",
    heading: "Out for delivery today",
    body: "Your order is out for delivery and should reach you shortly.",
  },
  Delivered: {
    subject: "✅ Your Aarvya Naturals Order Has Been Delivered",
    heading: "Delivered!",
    body: "Your order has been delivered. We hope you love it — we'd really appreciate a review once you've had a chance to try it.",
  },
  Cancelled: {
    subject: "Your Aarvya Naturals Order Has Been Cancelled",
    heading: "Order cancelled",
    body: "Your order has been cancelled. If a payment was made, any applicable refund will be processed shortly.",
  },
  RTO: {
    subject: "Your Aarvya Naturals Order is Being Returned to Us",
    heading: "Delivery unsuccessful",
    body: "The courier wasn't able to deliver your order and it's on its way back to us. We'll be in touch about next steps.",
  },
};

export async function sendOrderStatusUpdateEmail(data: OrderStatusEmailData) {
  const copy = STATUS_EMAIL_COPY[data.status];

  return resend.emails.send({
    from: `Aarvya Naturals <${EMAILS.orders}>`,
    to: data.customerEmail,
    subject: copy.subject,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;padding:30px;">

        <h1 style="color:#166534;margin-bottom:0;">
          🌿 Aarvya Naturals
        </h1>

        <p style="font-size:18px;">
          Hi <strong>${data.customerName}</strong>,
        </p>

        <h2 style="color:#0B3C8C;">${copy.heading}</h2>

        <p>${copy.body}</p>

        <div style="margin:25px 0;padding:18px;border:1px solid #d1d5db;border-radius:10px;">
          <strong>Order ID</strong><br/>
          ${data.orderId}
        </div>

        ${
          data.tracking?.trackingNumber
            ? `
        <div style="margin:25px 0;padding:18px;border:1px solid #d1d5db;border-radius:10px;">
          ${
            data.tracking.courier
              ? `<strong>Courier</strong><br/>${data.tracking.courier}<br/><br/>`
              : ""
          }
          <strong>Tracking Number</strong><br/>
          ${data.tracking.trackingNumber}
        </div>
        ${
          data.tracking.trackingUrl
            ? `<p><a href="${data.tracking.trackingUrl}" style="color:#0B3C8C;">Track your package →</a></p>`
            : ""
        }
        `
            : ""
        }

        <p>
          <a href="https://aarvyanaturals.in/orders" style="color:#0B3C8C;">View your order</a>
        </p>

        <hr style="margin:25px 0;border:none;border-top:1px solid #e5e7eb;" />

        <p style="font-size:12px;color:#6b7280;text-align:center;">
          <a href="https://aarvyanaturals.in/shipping-policy" style="color:#0B3C8C;text-decoration:none;">Shipping &amp; Delivery</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/refund-policy" style="color:#0B3C8C;text-decoration:none;">Refund &amp; Return</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/cancellation-policy" style="color:#0B3C8C;text-decoration:none;">Cancellation</a>
        </p>

        <p style="font-size:12px;color:#9ca3af;text-align:center;margin-top:10px;">
          © ${new Date().getFullYear()} Aarvya Naturals. All Rights Reserved.
        </p>

      </div>
    `,
  });
}

export async function sendOrderConfirmationEmail(
  data: OrderEmailData
) {
  const itemsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;">
          ${item.name} (${item.variant}) × ${item.quantity}
        </td>
        <td style="padding:8px 0;text-align:right;">
          ₹${item.price}
        </td>
      </tr>
    `
    )
    .join("");

  return resend.emails.send({
    from: `Aarvya Naturals <${EMAILS.orders}>`,
    to: data.customerEmail,
    subject: "🌿 Your Aarvya Naturals Order is Confirmed",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;padding:30px;">

        <h1 style="color:#166534;margin-bottom:0;">
          🌿 Aarvya Naturals
        </h1>

        <p style="font-size:18px;">
          Hi <strong>${data.customerName}</strong>,
        </p>

        <p>
          Thank you for shopping with Aarvya Naturals.
          Your order has been successfully confirmed.
        </p>

        <div style="margin:25px 0;padding:18px;border:1px solid #d1d5db;border-radius:10px;">
          <strong>Order ID</strong><br/>
          ${data.orderId}
        </div>

        <table width="100%" cellspacing="0" cellpadding="0">
          ${itemsHtml}
        </table>

        <hr style="margin:25px 0;" />

        <h3>Total Paid : ₹${data.total}</h3>

        <p>
          We'll notify you again once your order has been dispatched.
        </p>

        <p>
          Thank you for choosing Aarvya Naturals ❤️
        </p>

        <hr style="margin:25px 0;border:none;border-top:1px solid #e5e7eb;" />

        <p style="font-size:12px;color:#6b7280;text-align:center;">
          <a href="https://aarvyanaturals.in/shipping-policy" style="color:#0B3C8C;text-decoration:none;">Shipping &amp; Delivery</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/refund-policy" style="color:#0B3C8C;text-decoration:none;">Refund &amp; Return</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/cancellation-policy" style="color:#0B3C8C;text-decoration:none;">Cancellation</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/privacy-policy" style="color:#0B3C8C;text-decoration:none;">Privacy Policy</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/terms-and-conditions" style="color:#0B3C8C;text-decoration:none;">Terms &amp; Conditions</a>
        </p>

        <p style="font-size:12px;color:#9ca3af;text-align:center;margin-top:10px;">
          © ${new Date().getFullYear()} Aarvya Naturals. All Rights Reserved.
        </p>

      </div>
    `,
  });
}

export async function sendAdminOrderNotification(
  data: OrderEmailData
) {
  const itemsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;">
          ${item.name} (${item.variant}) × ${item.quantity}
        </td>
        <td style="padding:8px 0;text-align:right;">
          ₹${item.price}
        </td>
      </tr>
    `
    )
    .join("");

return resend.emails.send({
    from: `Aarvya Naturals <${EMAILS.orders}>`,
    to: "aarvya12@gmail.com",

    subject:
      data.total >= 5000
        ? `🔥 High Value Order Received - ₹${data.total}`
        : `🛒 New Order Received`,

    html: `
      <div style="font-family:Arial,sans-serif;max-width:700px;margin:auto;padding:30px;">

        <h1 style="color:#166534;">
          🛒 New Order Received
        </h1>

        <p>
          A customer has placed a new order on
          <strong>Aarvya Naturals</strong>.
        </p>

        <hr/>

        <p><strong>Order ID</strong><br/>
        ${data.orderId}</p>

        <p><strong>Customer</strong><br/>
        ${data.customerName}</p>

        ${
          data.customerMobile
            ? `<p><strong>Mobile</strong><br/>${data.customerMobile}</p>`
            : ""
        }

        <p><strong>Email</strong><br/>
        ${data.customerEmail}</p>

        ${
          data.customerAddress
            ? `<p><strong>Delivery Address</strong><br/>${data.customerAddress}</p>`
            : ""
        }

        ${
          data.paymentId
            ? `<p><strong>Payment ID</strong><br/>${data.paymentId}</p>`
            : ""
        }

        <hr/>

        <table width="100%" cellspacing="0" cellpadding="0">
          ${itemsHtml}
        </table>

        <hr/>

        <h2 style="color:#166534;">
          Grand Total : ₹${data.total}
        </h2>

        <p>
          Please process this order from the Admin Panel.
        </p>

      </div>
    `,
  });
}
// ----- Abandoned cart / wishlist reminder emails -----

export type ReminderItem = {
  name: string;
  variant?: string;
  price: number;
  image: string;
  url: string;
  source: "cart" | "wishlist";
};

export type ReminderEmailData = {
  customerName: string;
  customerEmail: string;
  items: ReminderItem[];
  // Which reminder this is for this customer overall (1st, 2nd, ...) —
  // used only to rotate the subject line so repeat emails don't look
  // identical in an inbox.
  reminderNumber: number;
};

const REMINDER_SUBJECTS = [
  "🌿 You left something behind at Aarvya Naturals",
  "Still thinking about it? Your picks are waiting 🌿",
  "A little reminder from Aarvya Naturals 🌿",
  "Your Aarvya Naturals favourites are still here",
];

export async function sendCartWishlistReminderEmail(
  data: ReminderEmailData
) {
  const itemsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #f0f0f0;">
          <table cellpadding="0" cellspacing="0">
            <tr>
              <td style="padding-right:14px;">
                <img src="${item.image}" width="64" height="64" style="border-radius:10px;object-fit:cover;" />
              </td>
              <td>
                <strong>${item.name}</strong>${item.variant ? ` (${item.variant})` : ""}<br/>
                <span style="color:#166534;font-weight:700;">₹${item.price}</span>
                <span style="color:#9ca3af;font-size:12px;">
                  &nbsp;•&nbsp;${item.source === "cart" ? "In your cart" : "In your wishlist"}
                </span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    `
    )
    .join("");

  const subject =
    REMINDER_SUBJECTS[(data.reminderNumber - 1) % REMINDER_SUBJECTS.length];

  return resend.emails.send({
    from: `Aarvya Naturals <${EMAILS.orders}>`,
    to: data.customerEmail,
    subject,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:650px;margin:auto;padding:30px;">

        <h1 style="color:#166534;margin-bottom:0;">
          🌿 Aarvya Naturals
        </h1>

        <p style="font-size:18px;">
          Hi <strong>${data.customerName}</strong>,
        </p>

        <p>
          You've still got a few premium picks waiting for you — grab them
          before they're gone.
        </p>

        <table width="100%" cellspacing="0" cellpadding="0" style="margin:20px 0;">
          ${itemsHtml}
        </table>

        <div style="text-align:center;margin:30px 0;">
          <a href="https://aarvyanaturals.in/cart"
             style="background:#0B3C8C;color:#fff;text-decoration:none;font-weight:700;padding:14px 32px;border-radius:999px;display:inline-block;">
            Complete Your Order
          </a>
        </div>

        <p>
          Thank you for choosing Aarvya Naturals ❤️
        </p>

        <hr style="margin:25px 0;border:none;border-top:1px solid #e5e7eb;" />

        <p style="font-size:12px;color:#6b7280;text-align:center;">
          <a href="https://aarvyanaturals.in/shipping-policy" style="color:#0B3C8C;text-decoration:none;">Shipping &amp; Delivery</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/refund-policy" style="color:#0B3C8C;text-decoration:none;">Refund &amp; Return</a>
          &nbsp;•&nbsp;
          <a href="https://aarvyanaturals.in/privacy-policy" style="color:#0B3C8C;text-decoration:none;">Privacy Policy</a>
        </p>

        <p style="font-size:12px;color:#9ca3af;text-align:center;margin-top:10px;">
          You're receiving this because you have items saved in your cart or
          wishlist on Aarvya Naturals.
        </p>

        <p style="font-size:12px;color:#9ca3af;text-align:center;margin-top:4px;">
          © ${new Date().getFullYear()} Aarvya Naturals. All Rights Reserved.
        </p>

      </div>
    `,
  });
}
