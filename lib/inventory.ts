import { doc, getDoc, updateDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { CartItem } from "@/context/CartContext";
import {
  isUnitTracked,
  parseWeightToGrams,
  buildRawEntriesBySlug,
  totalUnitsFromEntries,
  totalGramsFromEntries,
} from "@/lib/inventoryShared";

// Re-exported for backward compatibility — everything else in the
// app that imports these two from "@/lib/inventory" keeps working.
export { isUnitTracked, parseWeightToGrams };

/** Admin-only formatting — never surface this to customers. */
export function formatGrams(grams: number): string {
  if (grams >= 1000) {
    return `${(grams / 1000).toFixed(grams % 1000 === 0 ? 0 : 1)} kg`;
  }
  return `${grams} g`;
}

/** Admin-only formatting for unit-tracked products. */
export function formatUnits(units: number): string {
  return `${units} pc${units === 1 ? "" : "s"}`;
}

/**
 * ⚠️ No longer called anywhere in the app. Kept only so nothing
 * breaks if something still imports it. Stock is now deducted when
 * an order reaches "Delivered" instead — see
 * deductInventoryOnDelivery below — so that a cancelled-before-
 * shipping order never needs a manual stock reversal.
 */
export async function decrementStockForOrder(cart: CartItem[]) {
  const productItems = cart.filter((item) => item.type === "product");

  await Promise.all(
    productItems.map(async (item) => {
      try {
        const ref = doc(db, "products", item.slug);
        const snap = await getDoc(ref);
        if (!snap.exists()) return;

        const data = snap.data();
        const unitTracked = (data.variants?.length ?? 0) === 1;

        if (unitTracked) {
          if (typeof data.stockUnits !== "number") return;
          const newUnits = Math.max(0, data.stockUnits - item.quantity);
          await updateDoc(ref, { stockUnits: newUnits, stock: newUnits > 0 });
        } else {
          if (typeof data.stockGrams !== "number") return;
          const grams = parseWeightToGrams(item.variant) * item.quantity;
          if (grams <= 0) return;
          const newGrams = Math.max(0, data.stockGrams - grams);
          await updateDoc(ref, { stockGrams: newGrams, stock: newGrams > 0 });
        }
      } catch (err) {
        console.error(`Stock update failed for ${item.slug}:`, err);
      }
    })
  );
}

/**
 * Called when an admin marks an order as "Delivered". Deducts real
 * stock for everything in the order:
 *  - Regular products deduct directly.
 *  - Combos are expanded into their component products (including
 *    free bonus items) — there's no separate "combo stock", a combo
 *    is just a bundle of products that already have their own stock.
 *
 * If the same product appears twice in one order (bought on its own
 * AND inside a combo), the two are merged into a single total BEFORE
 * any Firestore read/write happens — reading and writing each
 * product only once avoids a race condition where two separate
 * updates could overwrite each other.
 *
 * Only touches products that already have a stock number set by an
 * admin. Never throws — a stock-tracking hiccup should never block
 * the order status update itself.
 *
 * ⚠️ No longer called from the admin order page. Stock is now
 * reserved at order-creation time (not deducted at delivery) via
 * the Available/Reserved/Shipped/Completed model in
 * lib/inventoryAdmin.ts, run server-side (admin SDK) from
 * /api/admin/update-order-status. lib/inventoryAdmin.ts has its own
 * admin-SDK equivalent of this exact function, used only as a
 * fallback for orders placed before that model existed (see
 * legacyDeductOnDelivery there). Kept here, unused, only so nothing
 * breaks if something still imports this.
 */
export async function deductInventoryOnDelivery(cart: CartItem[]) {
  const rawBySlug = buildRawEntriesBySlug(cart);

  await Promise.all(
    Array.from(rawBySlug.entries()).map(async ([slug, entries]) => {
      try {
        const ref = doc(db, "products", slug);
        const snap = await getDoc(ref);
        if (!snap.exists()) return;

        const data = snap.data();
        const unitTracked = (data.variants?.length ?? 0) === 1;

        if (unitTracked) {
          if (typeof data.stockUnits !== "number") return;

          const totalUnits = totalUnitsFromEntries(entries);

          const newUnits = Math.max(0, data.stockUnits - totalUnits);
          await updateDoc(ref, { stockUnits: newUnits, stock: newUnits > 0 });
        } else {
          if (typeof data.stockGrams !== "number") return;

          const totalGrams = totalGramsFromEntries(entries);
          if (totalGrams <= 0) return;

          const newGrams = Math.max(0, data.stockGrams - totalGrams);
          await updateDoc(ref, { stockGrams: newGrams, stock: newGrams > 0 });
        }
      } catch (err) {
        console.error(`Stock deduction failed for ${slug}:`, err);
      }
    })
  );
}

/** Manual weight-based adjustment (+500g, -250g) — multi-pack products. */
export async function adjustStock(slug: string, deltaGrams: number) {
  const ref = doc(db, "products", slug);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;

  const current = (snap.data().stockGrams as number) ?? 0;
  const newGrams = Math.max(0, current + deltaGrams);

  await updateDoc(ref, { stockGrams: newGrams, stock: newGrams > 0 });
}

/** Manual unit-based adjustment (+1, -1) — single-pack products. */
export async function adjustStockUnits(slug: string, delta: number) {
  const ref = doc(db, "products", slug);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;

  const current = (snap.data().stockUnits as number) ?? 0;
  const newUnits = Math.max(0, current + delta);

  await updateDoc(ref, { stockUnits: newUnits, stock: newUnits > 0 });
}

/** Set an exact weight-based stock value (typed directly in the modal). */
export async function setStock(slug: string, grams: number) {
  const newGrams = Math.max(0, grams);
  await updateDoc(doc(db, "products", slug), {
    stockGrams: newGrams,
    stock: newGrams > 0,
  });
}

/** Set an exact unit-based stock value (typed directly in the modal). */
export async function setStockUnits(slug: string, units: number) {
  const newUnits = Math.max(0, units);
  await updateDoc(doc(db, "products", slug), {
    stockUnits: newUnits,
    stock: newUnits > 0,
  });
}
