import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
  writeBatch,
} from "firebase/firestore";

import { db } from "@/lib/firebase";
import type { CartItem } from "@/context/CartContext";

// Cart lives primarily in localStorage for speed — this is a shadow
// copy in Firestore, kept in sync for logged-in users only, so the
// abandoned-cart reminder job (which runs server-side, with no access
// to anyone's browser storage) can see what people have sitting in
// their cart.

function cartDocId(item: Pick<CartItem, "id" | "type" | "variant">) {
  const safeVariant = item.variant.replace(/[^a-zA-Z0-9]+/g, "-");
  return `${item.type}-${item.id}-${safeVariant}`;
}

export async function syncCartToFirestore(
  uid: string,
  cart: CartItem[],
  userEmail: string | null,
  userName: string | null
) {
  const cartRef = collection(db, "users", uid, "cart");
  const existingSnap = await getDocs(cartRef);
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  const currentIds = new Set(cart.map((item) => cartDocId(item)));

  const batch = writeBatch(db);

  // Upsert current cart items. New items get addedAt + reminder
  // tracking fields initialized; existing items just get their
  // quantity/price refreshed without touching reminder history.
  for (const item of cart) {
    const id = cartDocId(item);
    const ref = doc(cartRef, id);

    const baseFields = {
      id: item.id,
      slug: item.slug,
      name: item.name,
      image: item.image,
      variant: item.variant,
      price: item.price,
      quantity: item.quantity,
      type: item.type,
      updatedAt: serverTimestamp(),
      // Denormalized here (rather than looked up server-side via
      // Firebase Admin Auth) specifically so the reminder-email cron
      // job never has to import firebase-admin/auth — that import
      // pulls in a package that crashes Vercel's Node runtime. See
      // lib/firebaseAdminFirestore.ts for the full explanation.
      userEmail: userEmail ?? null,
      userName: userName ?? null,
    };

    if (existingIds.has(id)) {
      batch.set(ref, baseFields, { merge: true });
    } else {
      batch.set(ref, {
        ...baseFields,
        addedAt: serverTimestamp(),
        remindersSent: 0,
        lastReminderAt: null,
      });
    }
  }

  // Remove Firestore docs for items no longer in the local cart
  // (removed, or checked out — checkout calls clearCartInFirestore
  // separately, but this also covers plain removals).
  for (const existingId of existingIds) {
    if (!currentIds.has(existingId)) {
      batch.delete(doc(cartRef, existingId));
    }
  }

  await batch.commit();
}

export async function clearCartInFirestore(uid: string) {
  const cartRef = collection(db, "users", uid, "cart");
  const snap = await getDocs(cartRef);

  if (snap.empty) return;

  const batch = writeBatch(db);
  snap.docs.forEach((d) => batch.delete(d.ref));
  await batch.commit();
}
