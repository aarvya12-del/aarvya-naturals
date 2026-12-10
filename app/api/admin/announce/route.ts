export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Emailing a few hundred customers in batches can take a little while.
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { Resend } from "resend";
import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import { verifyFirebaseIdToken } from "@/lib/verifyFirebaseIdToken";
import { ADMIN_EMAILS } from "@/config/admin";
import { absoluteUrl } from "@/lib/absoluteUrl";
import { EMAILS } from "@/lib/notifications";

const resend = new Resend(process.env.RESEND_API_KEY);

type Change = { weight: string; oldPrice: number; newPrice: number };

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function buildEmail(opts: {
  kind: "new_product" | "price_change";
  customerName: string;
  productName: string;
  productUrl: string;
  imageUrl?: string;
  message: string;
  changes: Change[];
}) {
  const { kind, customerName, productName, productUrl, imageUrl, message, changes } = opts;

  const changesHtml =
    kind === "price_change" && changes.length > 0
      ? `<table width="100%" cellspacing="0" cellpadding="0" style="margin:18px 0;border:1px solid #e5e7eb;border-radius:10px;">
          ${changes
            .map(
              (c) => `<tr>
                <td style="padding:10px 14px;">${esc(c.weight)}</td>
                <td style="padding:10px 14px;text-align:right;">
                  <span style="color:#9ca3af;text-decoration:line-through;">₹${c.oldPrice}</span>
                  &nbsp;<strong style="color:${c.newPrice < c.oldPrice ? "#15803d" : "#b91c1c"};">₹${c.newPrice}</strong>
                </td>
              </tr>`
            )
            .join("")}
        </table>`
      : "";

  const heading =
    kind === "new_product"
      ? `🆕 New at Aarvya Naturals: ${esc(productName)}`
      : `💰 Price update: ${esc(productName)}`;

  return {
    subject:
      kind === "new_product"
        ? `🆕 New arrival: ${productName}`
        : `💰 Price update on ${productName}`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:28px;">
        <h1 style="color:#0B3C8C;margin:0 0 4px;font-size:22px;">🌿 Aarvya Naturals</h1>
        <p style="margin:18px 0 6px;">Hi <strong>${esc(customerName || "there")}</strong>,</p>
        <h2 style="margin:6px 0 12px;font-size:20px;">${heading}</h2>
        ${imageUrl ? `<img src="${esc(imageUrl)}" alt="${esc(productName)}" style="width:100%;max-width:544px;border-radius:12px;" />` : ""}
        <p style="font-size:15px;line-height:1.6;">${esc(message)}</p>
        ${changesHtml}
        <p style="margin:24px 0;">
          <a href="${esc(productUrl)}" style="background:#0B3C8C;color:#ffffff;padding:13px 28px;border-radius:999px;text-decoration:none;font-weight:bold;">
            View product
          </a>
        </p>
        <p style="font-size:12px;color:#9ca3af;margin-top:30px;">
          You are receiving this because you have an account with Aarvya Naturals.
          Questions? Write to ${EMAILS.support}.
        </p>
      </div>
    `,
  };
}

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
      return NextResponse.json({ success: false, message: "Invalid or expired session" }, { status: 401 });
    }
    if (!email || !ADMIN_EMAILS.includes(email)) {
      return NextResponse.json({ success: false, message: "Not authorized" }, { status: 403 });
    }

    const body = await req.json();
    const kind = body.kind as "new_product" | "price_change";
    const productSlug = String(body.productSlug || "").trim();
    const productName = String(body.productName || "").trim();
    const image = body.image ? String(body.image) : "";
    const extraMessage = String(body.message || "").trim().slice(0, 300);
    const sendEmail = body.sendEmail === true;
    const lowestPrice = Number(body.fromPrice) || 0;

    const changes: Change[] = Array.isArray(body.changes)
      ? body.changes
          .map((c: Change) => ({
            weight: String(c.weight || ""),
            oldPrice: Number(c.oldPrice),
            newPrice: Number(c.newPrice),
          }))
          .filter(
            (c: Change) =>
              c.weight && c.oldPrice > 0 && c.newPrice > 0 && c.oldPrice !== c.newPrice
          )
      : [];

    if (kind !== "new_product" && kind !== "price_change") {
      return NextResponse.json({ success: false, message: "Unknown announcement type" }, { status: 400 });
    }
    if (!productSlug || !productName) {
      return NextResponse.json({ success: false, message: "Missing product" }, { status: 400 });
    }
    if (kind === "price_change" && changes.length === 0) {
      return NextResponse.json({ success: false, message: "No price changes to announce" }, { status: 400 });
    }

    const title =
      kind === "new_product"
        ? `New: ${productName}`
        : `Price update: ${productName}`;

    const message =
      extraMessage ||
      (kind === "new_product"
        ? `${productName} has just arrived at Aarvya Naturals${
            lowestPrice > 0 ? `, starting at ₹${lowestPrice}` : ""
          }. Have a look!`
        : `The price of ${productName} has changed. See the new prices below.`);

    // 1) In-site announcement (bell + new-product strip)
    const docRef = await adminDbOnly.collection("announcements").add({
      kind,
      title,
      message,
      productSlug,
      productName,
      image: image || null,
      changes: kind === "price_change" ? changes : [],
      createdAt: Date.now(),
      createdBy: email,
      emailed: sendEmail,
    });

    // 2) Email every registered customer (optional)
    let emailsSent = 0;
    let emailsFailed = 0;

    if (sendEmail) {
      const usersSnap = await adminDbOnly.collection("users").get();
      const seen = new Set<string>();
      const recipients: { email: string; name: string }[] = [];

      usersSnap.forEach((d) => {
        const u = d.data();
        const addr = typeof u.email === "string" ? u.email.trim().toLowerCase() : "";
        if (!addr || !addr.includes("@") || u.isActive === false) return;
        if (ADMIN_EMAILS.map((a) => a.toLowerCase()).includes(addr)) return;
        if (seen.has(addr)) return;
        seen.add(addr);
        recipients.push({ email: addr, name: String(u.name || "") });
      });

      const productUrl = absoluteUrl(`/products/${productSlug}`);
      const imageUrl = image ? absoluteUrl(image) : undefined;

      for (let i = 0; i < recipients.length; i += 100) {
        const chunk = recipients.slice(i, i + 100);

        const batch = chunk.map((r) => {
          const mail = buildEmail({
            kind,
            customerName: r.name,
            productName,
            productUrl,
            imageUrl,
            message,
            changes,
          });
          return {
            from: `Aarvya Naturals <${EMAILS.orders}>`,
            to: r.email,
            subject: mail.subject,
            html: mail.html,
          };
        });

        try {
          const res = await resend.batch.send(batch);
          if (res.error) {
            console.error("Announcement email batch failed:", res.error);
            emailsFailed += chunk.length;
          } else {
            emailsSent += chunk.length;
          }
        } catch (err) {
          console.error("Announcement email batch threw:", err);
          emailsFailed += chunk.length;
        }
      }
    }

    return NextResponse.json({
      success: true,
      id: docRef.id,
      emailsSent,
      emailsFailed,
    });
  } catch (error) {
    console.error("announce failed:", error);
    return NextResponse.json(
      { success: false, message: "Could not send the announcement" },
      { status: 500 }
    );
  }
}
