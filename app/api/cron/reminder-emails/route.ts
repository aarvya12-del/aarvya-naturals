export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";

import { adminDbOnly as adminDb } from "@/lib/firebaseAdminFirestore";
import { sendCartWishlistReminderEmail, ReminderItem } from "@/lib/notifications";
import { getProductBySlug, getComboBySlug } from "@/lib/firestoreProducts";

// ----- Reminder cadence -----
// "Twice a week" for up to 2 months from when the item was first
// added. A daily cron checks eligibility against these, so the exact
// schedule works on any Vercel plan (Hobby only allows once-daily
// crons) — the interval math below is what actually spaces the
// emails out to ~2/week, not the cron frequency itself.
const REMINDER_INTERVAL_DAYS = 3.5; // ~twice a week
const CAMPAIGN_LENGTH_DAYS = 60; // ~2 months
const MIN_AGE_BEFORE_FIRST_REMINDER_DAYS = 1; // don't nag someone 5 minutes after they add something

const DAY_MS = 24 * 60 * 60 * 1000;

type DueDoc = {
  ref: FirebaseFirestore.DocumentReference;
  uid: string;
  source: "cart" | "wishlist";
  data: FirebaseFirestore.DocumentData;
};

function toDate(value: any): Date | null {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  return null;
}

function isDue(data: FirebaseFirestore.DocumentData, now: Date): boolean {
  const addedAt = toDate(data.addedAt);
  if (!addedAt) return false;

  const ageDays = (now.getTime() - addedAt.getTime()) / DAY_MS;
  if (ageDays > CAMPAIGN_LENGTH_DAYS) return false; // campaign window over
  if (ageDays < MIN_AGE_BEFORE_FIRST_REMINDER_DAYS) return false; // too soon

  const lastReminderAt = toDate(data.lastReminderAt);
  if (!lastReminderAt) return true; // never reminded yet, and old enough to

  const daysSinceLastReminder =
    (now.getTime() - lastReminderAt.getTime()) / DAY_MS;

  return daysSinceLastReminder >= REMINDER_INTERVAL_DAYS;
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");

  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
  }

  try {
    const now = new Date();

    const [cartSnap, wishlistSnap] = await Promise.all([
      adminDb.collectionGroup("cart").get(),
      adminDb.collectionGroup("wishlist").get(),
    ]);

    const dueDocs: DueDoc[] = [];

    for (const doc of cartSnap.docs) {
      if (!isDue(doc.data(), now)) continue;
      const uid = doc.ref.parent.parent?.id;
      if (!uid) continue;
      dueDocs.push({ ref: doc.ref, uid, source: "cart", data: doc.data() });
    }

    for (const doc of wishlistSnap.docs) {
      if (!isDue(doc.data(), now)) continue;
      const uid = doc.ref.parent.parent?.id;
      if (!uid) continue;
      dueDocs.push({ ref: doc.ref, uid, source: "wishlist", data: doc.data() });
    }

    if (dueDocs.length === 0) {
      return NextResponse.json({ success: true, usersEmailed: 0, itemsReminded: 0 });
    }

    // Group by user so someone with several due items gets ONE email,
    // not one per item.
    const byUser = new Map<string, DueDoc[]>();
    for (const d of dueDocs) {
      const list = byUser.get(d.uid) ?? [];
      list.push(d);
      byUser.set(d.uid, list);
    }

    // Cache product/combo lookups within this run — several users can
    // easily have the same popular item wishlisted.
    const productCache = new Map<string, Awaited<ReturnType<typeof getProductBySlug>>>();
    const comboCache = new Map<string, Awaited<ReturnType<typeof getComboBySlug>>>();

    let usersEmailed = 0;
    let itemsReminded = 0;

    for (const [, docs] of byUser) {
      // Email/name are denormalized onto each cart/wishlist doc at
      // write time (see cartSync.ts / WishlistContext.tsx) rather
      // than looked up here via Firebase Admin Auth — that import
      // pulls in a package that crashes Vercel's Node runtime, so
      // this route avoids it entirely.
      const email = docs.find((d) => d.data.userEmail)?.data.userEmail as
        | string
        | undefined;
      const name = docs.find((d) => d.data.userName)?.data.userName as
        | string
        | undefined;

      if (!email) continue; // pre-dates this feature — no email captured yet

      const items: ReminderItem[] = [];

      for (const d of docs) {
        if (d.source === "cart") {
          items.push({
            name: d.data.name,
            variant: d.data.variant,
            price: d.data.price,
            image: d.data.image?.startsWith("http")
              ? d.data.image
              : `https://aarvyanaturals.in${d.data.image}`,
            url: `https://aarvyanaturals.in/${d.data.type === "combo" ? "combo-offers" : "products"}/${d.data.slug}`,
            source: "cart",
          });
        } else {
          const type = d.data.type as "product" | "combo";
          const slug = d.data.slug as string;

          let details;
          if (type === "combo") {
            if (!comboCache.has(slug)) comboCache.set(slug, await getComboBySlug(slug));
            details = comboCache.get(slug);
          } else {
            if (!productCache.has(slug)) productCache.set(slug, await getProductBySlug(slug));
            details = productCache.get(slug);
          }

          if (!details) continue; // item no longer exists — skip silently

          const price =
            type === "combo"
              ? (details as any).price
              : (details as any).variants?.[0]?.price ?? 0;

          items.push({
            name: details.name,
            price,
            image: details.image?.startsWith("http")
              ? details.image
              : `https://aarvyanaturals.in${details.image}`,
            url: `https://aarvyanaturals.in/${type === "combo" ? "combo-offers" : "products"}/${slug}`,
            source: "wishlist",
          });
        }
      }

      if (items.length === 0) continue;

      const reminderNumber = Math.max(
        ...docs.map((d) => (d.data.remindersSent ?? 0) + 1)
      );

      try {
        await sendCartWishlistReminderEmail({
          customerName: name || "there",
          customerEmail: email,
          items,
          reminderNumber,
        });
      } catch (error) {
        console.error(`Failed to send reminder email to ${email}:`, error);
        continue; // don't mark as reminded if the email didn't actually send
      }

      // Mark every due doc for this user as reminded.
      const batch = adminDb.batch();
      for (const d of docs) {
        batch.update(d.ref, {
          remindersSent: FieldValue.increment(1),
          lastReminderAt: FieldValue.serverTimestamp(),
        });
      }
      await batch.commit();

      usersEmailed += 1;
      itemsReminded += docs.length;
    }

    return NextResponse.json({ success: true, usersEmailed, itemsReminded });
  } catch (error) {
    console.error("Reminder cron failed:", error);
    return NextResponse.json(
      { success: false, message: "Reminder job failed. Check server logs." },
      { status: 500 }
    );
  }
}
