// Server-only inventory logic — uses the Firestore Admin SDK
// (adminDbOnly, Firestore-only, no Auth — see lib/firebaseAdminFirestore.ts
// for why), so this file must only ever be imported from API routes,
// never from a "use client" component.
//
// INVENTORY MODEL
// "stockUnits" / "stockGrams" on a product doc mean AVAILABLE stock
// (what a customer can actually buy right now) — same meaning as
// before, but now decremented the moment an order is placed and
// paid for, not when it's delivered. Three more fields track stock
// that's no longer available but not yet completed:
//
//   stockUnits/stockGrams   — Available (customer-purchasable)
//   reservedUnits/Grams     — Reserved (paid for, not yet shipped)
//   shippedUnits/Grams      — Committed/Shipped (handed to courier)
//   completedUnits/Grams    — Completed (delivered) — cumulative ledger
//
// Available -> Reserved happens at order creation (reserveInventoryForOrder).
// Reserved -> Shipped happens when an order first reaches "Shipped"
//   (commitReservedToShipped).
// Shipped -> Completed happens when an order reaches "Delivered"
//   (finalizeDeliveredInventory).
// Reserved -> Available happens if an order is cancelled before
//   shipping (releaseReservedInventory).
//
// Every transition works off a per-order SNAPSHOT of what was
// actually reserved (order.inventoryReservation), not by
// recomputing from the cart — so a shortfall at reservation time
// (see below) or a later change to a combo's definition can never
// cause a later transition to move the wrong amount.

import { adminDbOnly } from "@/lib/firebaseAdminFirestore";
import type { Transaction } from "firebase-admin/firestore";
import type { CartItem } from "@/context/CartContext";
import {
  buildRawEntriesBySlug,
  totalUnitsFromEntries,
  totalGramsFromEntries,
} from "@/lib/inventoryShared";

export type InventoryReservation = Record<
  string,
  { unitsReserved?: number; gramsReserved?: number }
>;

export type InventoryShortfall = {
  slug: string;
  requestedUnits?: number;
  requestedGrams?: number;
  reservedUnits?: number;
  reservedGrams?: number;
};

/**
 * Reserves stock for a new order. Runs inside the SAME Firestore
 * transaction as order creation (see app/api/complete-order) so
 * "the payment is verified" and "stock is reserved" either both
 * happen or neither does.
 *
 * If a product doesn't have enough Available stock left (e.g. two
 * customers checking out at once), this does NOT throw or block the
 * order — money has already been captured by Razorpay by this
 * point, and failing the order after charging the customer would be
 * far worse than a small oversell. Instead it reserves whatever IS
 * available (clamped at 0) and records a shortfall entry so the
 * admin can see it on the order and handle it manually (contact the
 * customer, partial refund, restock, etc).
 *
 * Must be called with an already-open transaction — this function
 * only does transaction.get/update, it doesn't open or commit one.
 */
export async function reserveInventoryForOrder(
  tx: Transaction,
  cart: CartItem[]
): Promise<{ reservation: InventoryReservation; shortfalls: InventoryShortfall[] }> {
  const rawBySlug = buildRawEntriesBySlug(cart);
  const reservation: InventoryReservation = {};
  const shortfalls: InventoryShortfall[] = [];

  // Firestore transactions require ALL reads before ANY writes, so
  // read every product doc first, then apply writes in a second pass.
  const slugs = Array.from(rawBySlug.keys());
  const refs = slugs.map((slug) => adminDbOnly.collection("products").doc(slug));
  const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

  snaps.forEach((snap, i) => {
    const slug = slugs[i];
    const entries = rawBySlug.get(slug)!;
    if (!snap.exists) return;

    const data = snap.data()!;
    const unitTracked = (data.variants?.length ?? 0) === 1;

    if (unitTracked) {
      if (typeof data.stockUnits !== "number") return;

      const requested = totalUnitsFromEntries(entries);
      const available = Math.max(0, data.stockUnits);
      const reserved = Math.min(requested, available);

      tx.update(refs[i], {
        stockUnits: available - reserved,
        reservedUnits: (data.reservedUnits ?? 0) + reserved,
        stock: available - reserved > 0,
      });

      reservation[slug] = { unitsReserved: reserved };
      if (reserved < requested) {
        shortfalls.push({
          slug,
          requestedUnits: requested,
          reservedUnits: reserved,
        });
      }
    } else {
      if (typeof data.stockGrams !== "number") return;

      const requested = totalGramsFromEntries(entries);
      if (requested <= 0) return;
      const available = Math.max(0, data.stockGrams);
      const reserved = Math.min(requested, available);

      tx.update(refs[i], {
        stockGrams: available - reserved,
        reservedGrams: (data.reservedGrams ?? 0) + reserved,
        stock: available - reserved > 0,
      });

      reservation[slug] = { gramsReserved: reserved };
      if (reserved < requested) {
        shortfalls.push({
          slug,
          requestedGrams: requested,
          reservedGrams: reserved,
        });
      }
    }
  });

  return { reservation, shortfalls };
}

/** Reserved -> Shipped. Called the first time an order reaches "Shipped". */
export async function commitReservedToShipped(reservation: InventoryReservation) {
  const slugs = Object.keys(reservation);
  if (slugs.length === 0) return;

  await adminDbOnly.runTransaction(async (tx) => {
    const refs = slugs.map((slug) => adminDbOnly.collection("products").doc(slug));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const slug = slugs[i];
      const { unitsReserved, gramsReserved } = reservation[slug];
      const data = snap.data()!;

      if (unitsReserved) {
        const currentReserved = Math.max(0, data.reservedUnits ?? 0);
        const moving = Math.min(unitsReserved, currentReserved);
        tx.update(refs[i], {
          reservedUnits: currentReserved - moving,
          shippedUnits: (data.shippedUnits ?? 0) + moving,
        });
      }
      if (gramsReserved) {
        const currentReserved = Math.max(0, data.reservedGrams ?? 0);
        const moving = Math.min(gramsReserved, currentReserved);
        tx.update(refs[i], {
          reservedGrams: currentReserved - moving,
          shippedGrams: (data.shippedGrams ?? 0) + moving,
        });
      }
    });
  });
}

/**
 * Shipped -> Completed. Called when an order reaches "Delivered".
 * If the order was never marked "Shipped" first (admin jumped
 * straight to Delivered), moves directly from Reserved instead —
 * whichever pool actually still holds the stock.
 */
export async function finalizeDeliveredInventory(
  reservation: InventoryReservation,
  alreadyShipped: boolean
) {
  const slugs = Object.keys(reservation);
  if (slugs.length === 0) return;

  await adminDbOnly.runTransaction(async (tx) => {
    const refs = slugs.map((slug) => adminDbOnly.collection("products").doc(slug));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const slug = slugs[i];
      const { unitsReserved, gramsReserved } = reservation[slug];
      const data = snap.data()!;

      const sourceUnitsField = alreadyShipped ? "shippedUnits" : "reservedUnits";
      const sourceGramsField = alreadyShipped ? "shippedGrams" : "reservedGrams";

      if (unitsReserved) {
        const currentSource = Math.max(0, data[sourceUnitsField] ?? 0);
        const moving = Math.min(unitsReserved, currentSource);
        tx.update(refs[i], {
          [sourceUnitsField]: currentSource - moving,
          completedUnits: (data.completedUnits ?? 0) + moving,
        });
      }
      if (gramsReserved) {
        const currentSource = Math.max(0, data[sourceGramsField] ?? 0);
        const moving = Math.min(gramsReserved, currentSource);
        tx.update(refs[i], {
          [sourceGramsField]: currentSource - moving,
          completedGrams: (data.completedGrams ?? 0) + moving,
        });
      }
    });
  });
}

/**
 * Reserved -> Available. Called when an order is cancelled BEFORE
 * shipping — gives the reserved stock back so someone else can buy
 * it. If the order was placed before the reservation model existed
 * (empty reservation) this simply does nothing, which is correct:
 * a legacy order's stock was never taken out of Available in the
 * first place until delivery.
 */
export async function releaseReservedInventory(reservation: InventoryReservation) {
  const slugs = Object.keys(reservation);
  if (slugs.length === 0) return;

  await adminDbOnly.runTransaction(async (tx) => {
    const refs = slugs.map((slug) => adminDbOnly.collection("products").doc(slug));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const slug = slugs[i];
      const { unitsReserved, gramsReserved } = reservation[slug];
      const data = snap.data()!;

      if (unitsReserved) {
        const currentReserved = Math.max(0, data.reservedUnits ?? 0);
        const moving = Math.min(unitsReserved, currentReserved);
        const newAvailable = Math.max(0, data.stockUnits ?? 0) + moving;
        tx.update(refs[i], {
          reservedUnits: currentReserved - moving,
          stockUnits: newAvailable,
          stock: newAvailable > 0,
        });
      }
      if (gramsReserved) {
        const currentReserved = Math.max(0, data.reservedGrams ?? 0);
        const moving = Math.min(gramsReserved, currentReserved);
        const newAvailable = Math.max(0, data.stockGrams ?? 0) + moving;
        tx.update(refs[i], {
          reservedGrams: currentReserved - moving,
          stockGrams: newAvailable,
          stock: newAvailable > 0,
        });
      }
    });
  });
}

/**
 * Admin-SDK equivalent of lib/inventory.ts's deductInventoryOnDelivery
 * — the OLD behavior (deduct straight from Available at delivery).
 * Used ONLY as a fallback in /api/admin/update-order-status for
 * orders placed before the reservation model existed, which have no
 * order.inventoryReservation to work from.
 */
export async function legacyDeductOnDelivery(cart: CartItem[]) {
  const rawBySlug = buildRawEntriesBySlug(cart);
  const slugs = Array.from(rawBySlug.keys());
  if (slugs.length === 0) return;

  await adminDbOnly.runTransaction(async (tx) => {
    const refs = slugs.map((slug) => adminDbOnly.collection("products").doc(slug));
    const snaps = await Promise.all(refs.map((ref) => tx.get(ref)));

    snaps.forEach((snap, i) => {
      if (!snap.exists) return;
      const slug = slugs[i];
      const entries = rawBySlug.get(slug)!;
      const data = snap.data()!;
      const unitTracked = (data.variants?.length ?? 0) === 1;

      if (unitTracked) {
        if (typeof data.stockUnits !== "number") return;
        const totalUnits = totalUnitsFromEntries(entries);
        const newUnits = Math.max(0, data.stockUnits - totalUnits);
        tx.update(refs[i], { stockUnits: newUnits, stock: newUnits > 0 });
      } else {
        if (typeof data.stockGrams !== "number") return;
        const totalGrams = totalGramsFromEntries(entries);
        if (totalGrams <= 0) return;
        const newGrams = Math.max(0, data.stockGrams - totalGrams);
        tx.update(refs[i], { stockGrams: newGrams, stock: newGrams > 0 });
      }
    });
  });
}
