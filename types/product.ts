export interface ProductVariant {
  id: string;
  weight: string;
  price: number;
  mrp: number;
  stock: boolean;
}

export interface Product {
  id: number;
  slug: string;
  name: string;
  category: string;
  image: string;

  shortDescription: string;
  description: string;
  benefits: string[];

  variants: ProductVariant[];

  badge?: string;

  featured: boolean;
  bestseller: boolean;
  newArrival: boolean;

  // Set when an admin hides the product temporarily. It's invisible to
  // customers until this date (YYYY-MM-DD, India time), then returns
  // automatically.
  hiddenUntil?: string;

  stock: boolean;

  // WEIGHT-BASED tracking — used when a product has more than one
  // pack size (100g/250g/500g/1kg). Tracked in grams so one number
  // covers all pack sizes at once. stockGrams is AVAILABLE stock —
  // see lib/inventoryAdmin.ts for the full Available/Reserved/
  // Shipped/Completed model these four extra fields are part of.
  stockGrams?: number;
  lowStockAlertGrams?: number;
  reservedGrams?: number;
  shippedGrams?: number;
  completedGrams?: number;

  // UNIT-BASED tracking — used when a product only has ONE pack
  // option (a bottle of wine, a jar of honey, a fixed-size mix).
  // Tracked as a plain count of items, not weight. stockUnits is
  // AVAILABLE stock — same model as above, unit-tracked version.
  stockUnits?: number;
  lowStockAlertUnits?: number;
  reservedUnits?: number;
  shippedUnits?: number;
  completedUnits?: number;
}
