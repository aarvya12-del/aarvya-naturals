import type { CartItem } from "@/context/CartContext";
import type { Product } from "@/types/product";
import { comboProducts } from "@/data/comboProducts";

// These two are also re-exported from lib/inventory.ts for backward
// compatibility with existing imports — defined here (not there) so
// that file can import buildRawEntriesBySlug etc. from this one
// without creating a circular import between the two files.

/**
 * A product is "unit tracked" (pieces, not weight) when it only
 * has ONE pack option — a bottle of wine, a jar of honey, a fixed
 * breakfast mix. Anything with more than one weight option
 * (100g/250g/500g/1kg) is "weight tracked" instead. This is
 * inferred automatically from the product's own variants — no
 * extra admin decision needed.
 */
export function isUnitTracked(product: Pick<Product, "variants">): boolean {
  return product.variants.length === 1;
}

/** Converts a variant weight label ("250g", "1kg") into grams. */
export function parseWeightToGrams(weight: string): number {
  const trimmed = weight.trim().toLowerCase();

  if (trimmed.endsWith("kg")) return parseFloat(trimmed) * 1000;
  if (trimmed.endsWith("g")) return parseFloat(trimmed);
  if (trimmed.endsWith("ml")) return parseFloat(trimmed);
  if (trimmed.endsWith("l")) return parseFloat(trimmed) * 1000;

  return 0;
}

export type RawEntry = { weightLabel: string; packsBought: number };

/**
 * Expands a cart (products + combos) into a flat map of
 * slug -> raw entries, merging duplicate slugs (a product bought
 * standalone AND inside a combo) into one list BEFORE any Firestore
 * read/write happens. Shared by the client-side delivery deduction
 * (lib/inventory.ts) and the server-side reservation/shipping
 * transitions (lib/inventoryAdmin.ts) so both expand combos and
 * merge duplicates identically.
 */
export function buildRawEntriesBySlug(cart: CartItem[]): Map<string, RawEntry[]> {
  const rawBySlug = new Map<string, RawEntry[]>();

  function addEntry(slug: string, weightLabel: string, packsBought: number) {
    const list = rawBySlug.get(slug) ?? [];
    list.push({ weightLabel, packsBought });
    rawBySlug.set(slug, list);
  }

  for (const item of cart) {
    if (item.type === "product") {
      addEntry(item.slug, item.variant, item.quantity);
      continue;
    }

    // Combo — expand into its component products (paid + free items).
    const combo = comboProducts.find((c) => c.slug === item.slug);
    if (!combo) continue;

    for (const part of [...combo.products, ...combo.freeProducts]) {
      addEntry(part.slug, part.quantity, item.quantity);
    }
  }

  return rawBySlug;
}

/**
 * Total whole units needed for a unit-tracked product (a single-pack
 * item — see isUnitTracked in lib/inventory.ts). Combo component
 * quantities are usually weight strings ("100g"), but if a component
 * is itself unit-tracked its "quantity" is a plain count instead —
 * falls back to 1 per pack if it doesn't parse as a clean integer.
 */
export function totalUnitsFromEntries(entries: RawEntry[]): number {
  return entries.reduce((sum, e) => {
    const parsed = parseInt(e.weightLabel, 10);
    const isPlainNumber =
      Number.isFinite(parsed) && String(parsed) === e.weightLabel.trim();
    const perPack = isPlainNumber ? parsed : 1;
    return sum + perPack * e.packsBought;
  }, 0);
}

/** Total grams needed for a weight-tracked product (multi-pack item). */
export function totalGramsFromEntries(entries: RawEntry[]): number {
  return entries.reduce(
    (sum, e) => sum + parseWeightToGrams(e.weightLabel) * e.packsBought,
    0
  );
}
