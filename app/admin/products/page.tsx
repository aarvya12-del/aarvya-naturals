"use client";

import { useEffect, useState } from "react";
import {
  adjustStock,
  adjustStockUnits,
  formatGrams,
  formatUnits,
  isUnitTracked,
  parseWeightToGrams,
} from "@/lib/inventory";
import type { Product, ProductVariant } from "@/types/product";
import type { ComboProduct } from "@/data/comboProducts";
import { products as staticProducts } from "@/data/products";
import { comboProducts as staticCombos } from "@/data/comboProducts";
import {
  getAllProductsFromFirestore,
  saveProductToFirestore,
  updateProductInFirestore,
  deleteProductFromFirestore,
  isTemporarilyHidden,
  todayIST,
  getAllCombosFromFirestore,
  saveComboToFirestore,
  updateComboInFirestore,
  deleteComboFromFirestore,
} from "@/lib/firestoreProducts";
import { uploadProductImage } from "@/lib/uploadProductImage";
import {
  BUILT_IN_CATEGORIES,
  getAllCategories,
  getCategoryRenames,
  type CategoryRenames,
} from "@/lib/categories";
import { auth } from "@/lib/firebase";

const CATEGORIES = BUILT_IN_CATEGORIES;

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const formatDate = (d?: string) => {
  if (!d) return "";
  const [y, m, day] = d.split("-");
  return `${day}/${m}/${y}`;
};

// A date N days from now (YYYY-MM-DD, India time).
const dateInDays = (n: number) =>
  new Date(Date.now() + n * 86400000).toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });

// Turns raw Firebase errors into something an admin can act on.
function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code === "permission-denied") {
    return "Firestore refused the save (permission denied). Make sure you're logged in as the admin account and the latest firestore.rules are published.";
  }
  if (code === "storage/unauthorized") {
    return "Image upload was blocked. Publish storage.rules in Firebase Console → Storage → Rules, and make sure you're logged in as the admin account.";
  }
  if (code.startsWith("storage/")) {
    return `Image upload failed (${code}). Check that Firebase Storage is enabled for this project.`;
  }
  if (err instanceof Error && err.message) return err.message;
  return "Something went wrong. Please try again.";
}

type AnnounceDraft = {
  kind: "new_product" | "price_change";
  slug: string;
  name: string;
  image: string;
  fromPrice: number;
  changes: { weight: string; oldPrice: number; newPrice: number }[];
};

// Works out the other pack prices from the 100g price (or, if there is
// no 100g pack, from the first priced pack): price per gram x grams,
// rounded to the nearest rupee. Packs whose index is in `skip` were
// typed in by hand and are left alone.
function priceFromBase(variants: ProductVariant[], skip: number[]): ProductVariant[] {
  let baseIdx = variants.findIndex(
    (v) => parseWeightToGrams(v.weight) === 100 && Number(v.price) > 0
  );
  if (baseIdx < 0) {
    baseIdx = variants.findIndex(
      (v) => parseWeightToGrams(v.weight) > 0 && Number(v.price) > 0
    );
  }
  if (baseIdx < 0) return variants;

  const base = variants[baseIdx];
  const baseGrams = parseWeightToGrams(base.weight);

  return variants.map((v, i) => {
    if (i === baseIdx || skip.includes(i)) return v;
    const grams = parseWeightToGrams(v.weight);
    if (!(grams > 0)) return v;
    return {
      ...v,
      price: Math.round((Number(base.price) * grams) / baseGrams),
      mrp: Number(base.mrp) > 0 ? Math.round((Number(base.mrp) * grams) / baseGrams) : 0,
    };
  });
}

const emptyProduct = (): Product => ({
  id: Date.now(),
  slug: "",
  name: "",
  category: CATEGORIES[0],
  image: "",
  shortDescription: "",
  description: "",
  benefits: [],
  variants: [
    { id: "100g", weight: "100g", price: 0, mrp: 0, stock: true },
    { id: "250g", weight: "250g", price: 0, mrp: 0, stock: true },
    { id: "500g", weight: "500g", price: 0, mrp: 0, stock: true },
    { id: "1kg", weight: "1kg", price: 0, mrp: 0, stock: true },
  ],
  featured: false,
  bestseller: false,
  newArrival: false,
  stock: true,
  stockGrams: 0,
  lowStockAlertGrams: 500,
});

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [combos, setCombos] = useState<ComboProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [editingIsNew, setEditingIsNew] = useState(false);
  const [benefitsText, setBenefitsText] = useState("");
  const [newCategoryMode, setNewCategoryMode] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [customCategories, setCustomCategories] = useState<string[]>([]);
  const [categoryRenames, setCategoryRenames] = useState<CategoryRenames>({});
  const [removing, setRemoving] = useState<Product | null>(null);
  const [removeMode, setRemoveMode] = useState<"hide" | "delete">("hide");
  const [hideUntil, setHideUntil] = useState("");
  const [removeBusy, setRemoveBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [autoPricing, setAutoPricing] = useState(false);
  const [manualPacks, setManualPacks] = useState<number[]>([]);
  const [originalPrices, setOriginalPrices] = useState<Record<string, number>>({});
  const [announce, setAnnounce] = useState<AnnounceDraft | null>(null);
  const [announceEmail, setAnnounceEmail] = useState(true);
  const [announceMessage, setAnnounceMessage] = useState("");
  const [announceBusy, setAnnounceBusy] = useState(false);
  const [announceError, setAnnounceError] = useState<string | null>(null);

  const inventoryValue = products.reduce((total, product) => {
    if (isUnitTracked(product)) {
      return total + (product.stockUnits ?? 0) * (product.variants[0]?.price ?? 0);
    }

    const oneKg = product.variants.find(v => v.weight.toLowerCase() === "1kg");
    const pricePerKg = oneKg?.price ?? 0;

    return total + ((product.stockGrams ?? 0) / 1000) * pricePerKg;
  }, 0);


  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoading(true);
    setLoadError(null);
    try {
      const [p, c] = await Promise.all([
        getAllProductsFromFirestore({ includeHidden: true }),
        getAllCombosFromFirestore(),
      ]);
      setProducts(p);
      setCombos(c);

      try {
        setCustomCategories((await getAllCategories()).map((cat) => cat.name));
        setCategoryRenames(await getCategoryRenames());
      } catch {
        // Optional extra — the product form still works without it.
      }
    } catch (err) {
      console.error(err);
      setLoadError(describeError(err));
    } finally {
      setLoading(false);
    }
  }

  async function runMigration() {
    setMigrating(true);
    try {
      for (const product of staticProducts) {
        await saveProductToFirestore(product as Product);
      }
      for (const combo of staticCombos) {
        await saveComboToFirestore(combo);
      }
      await load();
      alert("Migration complete! Your catalog now lives in Firestore.");
    } catch (err) {
      console.error(err);
      alert(
        "Migration failed — check the browser console. Likely a Firestore rules issue (make sure the products/combos rules were published)."
      );
    } finally {
      setMigrating(false);
    }
  }

  async function toggleStock(product: Product) {
    const newStock = !product.stock;
    setProducts((prev) =>
      prev.map((p) => (p.slug === product.slug ? { ...p, stock: newStock } : p))
    );
    try {
      await updateProductInFirestore(product.slug, { stock: newStock });
    } catch (err) {
      console.error(err);
      alert("Failed to update stock status.");
      load();
    }
  }

  function openRemove(product: Product) {
    setRemoveError(null);
    setRemoveMode("hide");
    setHideUntil(dateInDays(14));
    setRemoving(product);
  }

  function combosUsing(slug: string): ComboProduct[] {
    return combos.filter(
      (c) =>
        (c.products ?? []).some((i) => i.slug === slug) ||
        (c.freeProducts ?? []).some((i) => i.slug === slug)
    );
  }

  async function confirmRemove() {
    if (!removing) return;
    setRemoveError(null);

    if (removeMode === "hide" && (!hideUntil || hideUntil <= todayIST())) {
      setRemoveError("Choose a date in the future for the product to come back on.");
      return;
    }

    setRemoveBusy(true);
    try {
      if (removeMode === "delete") {
        await deleteProductFromFirestore(removing.slug);
        setProducts((prev) => prev.filter((p) => p.slug !== removing.slug));
        setNotice(`"${removing.name}" was deleted permanently.`);
      } else {
        const hidden: Product = { ...removing, hiddenUntil: hideUntil };
        await saveProductToFirestore(hidden);
        setProducts((prev) => prev.map((p) => (p.slug === hidden.slug ? hidden : p)));
        setNotice(
          `"${removing.name}" is hidden from customers and will come back automatically on ${formatDate(hideUntil)}.`
        );
      }
      setRemoving(null);
    } catch (err) {
      console.error(err);
      setRemoveError(describeError(err));
    } finally {
      setRemoveBusy(false);
    }
  }

  async function bringBack(product: Product) {
    try {
      const restored = JSON.parse(
        JSON.stringify({ ...product, hiddenUntil: undefined })
      ) as Product;
      await saveProductToFirestore(restored);
      setProducts((prev) => prev.map((p) => (p.slug === restored.slug ? restored : p)));
      setNotice(`"${product.name}" is back on the website.`);
    } catch (err) {
      console.error(err);
      setLoadError(describeError(err));
    }
  }

  async function deleteCombo(combo: ComboProduct) {
    if (!confirm(`Delete "${combo.name}"? This can't be undone.`)) return;
    try {
      await deleteComboFromFirestore(combo.slug);
      setCombos((prev) => prev.filter((c) => c.slug !== combo.slug));
    } catch (err) {
      console.error(err);
      alert("Failed to delete combo.");
    }
  }

  async function updateComboPrice(combo: ComboProduct, newPrice: number) {
    setCombos((prev) =>
      prev.map((c) => (c.slug === combo.slug ? { ...c, price: newPrice } : c))
    );
    try {
      await updateComboInFirestore(combo.slug, { price: newPrice });
    } catch (err) {
      console.error(err);
      alert("Failed to update combo price.");
      load();
    }
  }

  function openEditor(product: Product, isNew: boolean) {
    setSaveError(null);
    setEditingIsNew(isNew);
    setBenefitsText((product.benefits ?? []).join("\n"));
    setNewCategoryMode(false);
    setAutoPricing(isNew);
    setManualPacks([]);
    setOriginalPrices(
      Object.fromEntries(
        product.variants.map((v) => [v.weight.trim().toLowerCase(), Number(v.price)])
      )
    );
    setEditing(product);
  }

  function closeEditor() {
    setEditing(null);
    setSaveError(null);
  }

  async function handleImageFile(file: File) {
    if (!editing) return;
    setSaveError(null);

    if (!file.type.startsWith("image/")) {
      setSaveError("Please choose an image file (JPG, PNG or WebP).");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setSaveError("That image is over 15 MB — please pick a smaller one.");
      return;
    }

    setUploading(true);
    try {
      const url = await uploadProductImage(
        file,
        editing.slug || slugify(editing.name) || "product"
      );
      setEditing((prev) => (prev ? { ...prev, image: url } : prev));
    } catch (err) {
      console.error(err);
      setSaveError(describeError(err));
    } finally {
      setUploading(false);
    }
  }

  async function saveEditingProduct() {
    if (!editing) return;
    setSaveError(null);

    const name = editing.name.trim();
    const slug = slugify(editing.slug || name);
    const category = editing.category.trim();
    const image = editing.image.trim();

    if (!name) {
      setSaveError("Please enter the product name.");
      return;
    }
    if (!slug) {
      setSaveError("Please enter a slug (the product's web address).");
      return;
    }
    if (editingIsNew && products.some((p) => p.slug === slug)) {
      setSaveError(
        `A product with the slug "${slug}" already exists. Change the slug, or edit that product instead.`
      );
      return;
    }
    if (!category) {
      setSaveError("Please choose or type a category.");
      return;
    }
    if (!image) {
      setSaveError("Please upload a product image.");
      return;
    }
    if (/^https?:\/\//i.test(image)) {
      let host = "";
      try {
        host = new URL(image).hostname;
      } catch {
        host = "";
      }
      if (host !== "firebasestorage.googleapis.com" && host !== "storage.googleapis.com") {
        setSaveError(
          "Pasted image links must come from Firebase Storage. Please use the upload button instead — links from other websites can't be shown on the site."
        );
        return;
      }
    } else if (!image.startsWith("/")) {
      setSaveError(
        "The image must be uploaded, or be a path starting with / (for example /images/products/almond.png)."
      );
      return;
    }
    if (editing.variants.length === 0) {
      setSaveError("Add at least one pack size with a price.");
      return;
    }

    const seenWeights = new Set<string>();
    const variants: ProductVariant[] = [];

    for (let i = 0; i < editing.variants.length; i++) {
      const v = editing.variants[i];
      const weight = v.weight.trim();
      const price = Number(v.price);
      const mrp = Number(v.mrp) > 0 ? Number(v.mrp) : price;

      if (!weight) {
        setSaveError(`Pack size #${i + 1} needs a label (e.g. 250g).`);
        return;
      }
      if (!(price > 0)) {
        setSaveError(`Pack size "${weight}" needs a price above ₹0.`);
        return;
      }
      if (mrp < price) {
        setSaveError(
          `For "${weight}", MRP can't be lower than the selling price (leave MRP empty to use the price).`
        );
        return;
      }
      if (seenWeights.has(weight.toLowerCase())) {
        setSaveError(`Pack size "${weight}" is listed twice.`);
        return;
      }
      seenWeights.add(weight.toLowerCase());

      variants.push({
        id: slugify(weight) || `pack-${i}`,
        weight,
        price,
        mrp,
        stock: true,
      });
    }

    // Keep pack sizes in order, smallest first, so "Starting price" and
    // the default size on the product page are always the cheapest pack.
    if (variants.every((v) => parseWeightToGrams(v.weight) > 0)) {
      variants.sort(
        (a, b) => parseWeightToGrams(a.weight) - parseWeightToGrams(b.weight)
      );
    }

    const unitTracked = variants.length === 1;

    // With 2+ pack sizes, stock is tracked in grams, so every size
    // must be something we can convert to grams (100g, 1kg, 500ml...).
    if (!unitTracked) {
      const bad = variants.find((v) => !(parseWeightToGrams(v.weight) > 0));
      if (bad) {
        setSaveError(
          `With more than one pack size, labels must be weights like 100g, 250g, 1kg or 500ml — "${bad.weight}" isn't one. (A product with a single pack size can be labelled anything.)`
        );
        return;
      }
    }

    const qty = unitTracked
      ? Number(editing.stockUnits ?? 0)
      : Number(editing.stockGrams ?? 0);

    if (!Number.isFinite(qty) || qty < 0) {
      setSaveError("Current stock can't be negative.");
      return;
    }

    const benefits = benefitsText
      .split("\n")
      .map((b) => b.trim())
      .filter(Boolean);

    const base: Product = {
      ...editing,
      name,
      slug,
      category,
      image,
      variants,
      benefits,
      badge: editing.badge?.trim() || undefined,
      stock: editing.stock && qty > 0,
    };

    // Firestore rejects `undefined`, so strip those keys out. Also
    // drops the stock fields that don't apply to this tracking style.
    const toSave = unitTracked
      ? {
          ...base,
          stockUnits: qty,
          lowStockAlertUnits: Number(editing.lowStockAlertUnits ?? 5),
          stockGrams: undefined,
          lowStockAlertGrams: undefined,
        }
      : {
          ...base,
          stockGrams: qty,
          lowStockAlertGrams: Number(editing.lowStockAlertGrams ?? 500),
          stockUnits: undefined,
          lowStockAlertUnits: undefined,
        };

    const clean = JSON.parse(JSON.stringify(toSave)) as Product;

    setSaving(true);
    try {
      await saveProductToFirestore(clean);
      await load();
      setNotice(
        clean.stock
          ? `✓ "${name}" is saved and live on the website.`
          : `"${name}" is saved, but customers can't see it yet because its stock is 0 or it's marked out of stock. Add stock to make it visible.`
      );

      // Offer to tell customers — only for products they can actually see.
      if (clean.stock && !isTemporarilyHidden(clean)) {
        const fromPrice = Math.min(...clean.variants.map((v) => v.price));

        if (editingIsNew) {
          openAnnounce({
            kind: "new_product",
            slug: clean.slug,
            name: clean.name,
            image: clean.image,
            fromPrice,
            changes: [],
          });
        } else {
          const changes = clean.variants.flatMap((v) => {
            const old = originalPrices[v.weight.trim().toLowerCase()];
            return old > 0 && old !== v.price
              ? [{ weight: v.weight, oldPrice: old, newPrice: v.price }]
              : [];
          });
          if (changes.length > 0) {
            openAnnounce({
              kind: "price_change",
              slug: clean.slug,
              name: clean.name,
              image: clean.image,
              fromPrice,
              changes,
            });
          }
        }
      }

      closeEditor();
    } catch (err) {
      console.error(err);
      setSaveError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  function updateVariant(index: number, field: keyof ProductVariant, value: string) {
    if (!editing) return;
    let variants = [...editing.variants];
    variants[index] = {
      ...variants[index],
      [field]: field === "price" || field === "mrp" ? Number(value) : value,
    };

    if (autoPricing) {
      if (field === "price" || field === "mrp") {
        if (parseWeightToGrams(variants[index].weight) === 100) {
          // The 100g price drives every pack that wasn't typed by hand.
          variants = priceFromBase(variants, manualPacks);
        } else if (!manualPacks.includes(index)) {
          // Typing a price into another pack means "I want this one
          // exactly" — stop overwriting it.
          setManualPacks([...manualPacks, index]);
        }
      } else if (field === "weight") {
        variants = priceFromBase(variants, manualPacks);
      }
    }

    setEditing({ ...editing, variants });
  }

  // One-click: recalculate every other pack from the 100g price,
  // discarding any hand-typed prices.
  function recalcFromBase() {
    if (!editing) return;
    setManualPacks([]);
    setEditing({ ...editing, variants: priceFromBase(editing.variants, []) });
  }

  function openAnnounce(draft: AnnounceDraft) {
    setAnnounceError(null);
    setAnnounceEmail(true);
    setAnnounceMessage("");
    setAnnounce(draft);
  }

  async function sendAnnouncement() {
    if (!announce) return;
    setAnnounceBusy(true);
    setAnnounceError(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error("Please log in again, then retry.");

      const res = await fetch("/api/admin/announce", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          kind: announce.kind,
          productSlug: announce.slug,
          productName: announce.name,
          image: announce.image,
          fromPrice: announce.fromPrice,
          changes: announce.changes,
          message: announceMessage,
          sendEmail: announceEmail,
        }),
      });
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Could not send the alert.");

      setNotice(
        announceEmail
          ? `✓ Customers were notified on the site and ${data.emailsSent} email${
              data.emailsSent === 1 ? "" : "s"
            } went out${data.emailsFailed ? ` (${data.emailsFailed} failed — check Resend)` : ""}.`
          : "✓ Customers were notified on the site (bell icon)."
      );
      setAnnounce(null);
    } catch (err) {
      console.error(err);
      setAnnounceError(err instanceof Error ? err.message : "Could not send the alert.");
    } finally {
      setAnnounceBusy(false);
    }
  }

  function addVariant() {
    if (!editing) return;
    setEditing({
      ...editing,
      variants: [
        ...editing.variants,
        { id: `pack-${Date.now()}`, weight: "", price: 0, mrp: 0, stock: true },
      ],
    });
  }

  function removeVariant(index: number) {
    if (!editing || editing.variants.length <= 1) return;
    setManualPacks([]);
    setEditing({
      ...editing,
      variants: editing.variants.filter((_, i) => i !== index),
    });
  }

  const categoryOptions = Array.from(
    new Set([
      ...CATEGORIES.map((c) => categoryRenames[c] ?? c),
      ...customCategories,
      ...products.map((p) => p.category).filter(Boolean),
    ])
  );

  const filteredProducts = products.filter((p)=>{const q=searchTerm.toLowerCase().trim();return p.name.toLowerCase().includes(q)||p.slug.toLowerCase().includes(q)||p.category.toLowerCase().includes(q);});
  const filteredCombos = combos.filter((c)=>{const q=searchTerm.toLowerCase().trim();return c.name.toLowerCase().includes(q)||c.slug.toLowerCase().includes(q)||c.category.toLowerCase().includes(q);});

  return (
    <div>

      <div className="mb-6">
        <div className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm max-w-sm">
          <p className="text-sm text-gray-500">Inventory Value</p>
          <h2 className="mt-2 text-3xl font-bold text-green-700">
            ₹{inventoryValue.toLocaleString("en-IN",{maximumFractionDigits:0})}
          </h2>
          <p className="mt-1 text-xs text-gray-400">Based on current selling price</p>
        </div>
      </div>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-[#0B3C8C]">Products</h1>
          <p className="mt-2 text-gray-500">
            {loading ? "Loading…" : `${products.length} products, ${combos.length} combos (live from Firestore)`}
          </p>
        </div>

        {!loading && (
          <div className="flex items-center gap-3">
            {products.length > 0 && (
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search products or combos..."
                className="w-72 rounded-full border border-gray-300 px-4 py-3 focus:border-[#0B3C8C] focus:outline-none"
              />
            )}
            <button
              onClick={() => openEditor(emptyProduct(), true)}
              className="rounded-full bg-[#0B3C8C] px-6 py-3 font-semibold text-white hover:bg-[#082f6a]"
            >
              + Add Product
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="mt-6 flex items-start justify-between gap-4 rounded-xl border border-green-300 bg-green-50 px-4 py-3 text-sm font-medium text-green-800">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="text-green-700 hover:text-green-900"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {loadError && (
        <div className="mt-6 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          ⚠ Couldn&apos;t load products: {loadError}{" "}
          <button onClick={load} className="underline">
            Try again
          </button>
        </div>
      )}

      {/* Migration prompt if Firestore has no products yet */}
      {!loading && !loadError && products.length === 0 && (
        <div className="mt-8 rounded-2xl border border-yellow-300 bg-yellow-50 p-8 text-center">
          <p className="text-lg font-semibold text-yellow-800">
            No products found in Firestore yet.
          </p>
          <p className="mt-2 text-yellow-700">
            Run this once to copy your existing catalog from the code files
            into Firestore. Safe to re-run — it won&apos;t create duplicates.
          </p>
          <button
            onClick={runMigration}
            disabled={migrating}
            className="mt-5 rounded-full bg-yellow-600 px-8 py-3 font-semibold text-white hover:bg-yellow-700 disabled:opacity-60"
          >
            {migrating ? "Migrating…" : "Migrate Catalog to Firestore"}
          </button>
        </div>
      )}

      {/* Products table */}
      {!loading && products.length > 0 && (
        <div className="mt-8 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-5 py-3">Name</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Starting Price</th>
                <th className="px-5 py-3">Stock</th>
                <th className="px-5 py-3">
                  Inventory
                  <span className="block text-[10px] font-normal text-gray-400">
                    Available (Reserved shown when &gt;0)
                  </span>
                </th>
                <th className="px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((p) => (
                <tr key={p.slug} className="border-t border-gray-100">
                  <td className="px-5 py-3 font-medium text-gray-800">{p.name}</td>
                  <td className="px-5 py-3 text-gray-600">{p.category}</td>
                  <td className="px-5 py-3 text-[#0B3C8C]">₹{p.variants[0]?.price}</td>
                  <td className="px-5 py-3">
                    <button
                      onClick={() => toggleStock(p)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        p.stock
                          ? "bg-green-100 text-green-700"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {p.stock ? "In Stock" : "Out of Stock"}
                    </button>
                    {isTemporarilyHidden(p) && (
                      <span className="mt-1 block text-[11px] font-semibold text-orange-600">
                        Hidden until {formatDate(p.hiddenUntil)}
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3">
                    {isUnitTracked(p) ? (
                      <>
                        <div className="flex items-center gap-2">
                          {typeof p.stockUnits === "number" ? (
                            <>
                              <span
                                className={`font-medium ${
                                  p.stockUnits <= (p.lowStockAlertUnits ?? 5)
                                    ? "text-red-600"
                                    : "text-gray-700"
                                }`}
                              >
                                {formatUnits(p.stockUnits)}
                              </span>

                              {p.stockUnits <= (p.lowStockAlertUnits ?? 5) && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600">
                                  LOW
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-gray-400">
                              Not tracked yet
                            </span>
                          )}
                        </div>

                        {/* Reserved: paid orders not yet shipped — held
                            back from Available above so it can't be
                            oversold. Only shown when non-zero to keep
                            the common case (nothing reserved) uncluttered. */}
                        {Boolean(p.reservedUnits) && (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Reserved: {formatUnits(p.reservedUnits!)}
                            </span>
                          </div>
                        )}

                        <div className="mt-1 flex gap-1">
                          {[
                            { label: "+1", delta: 1 },
                            { label: "+5", delta: 5 },
                            { label: "-1", delta: -1 },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              onClick={async () => {
                                await adjustStockUnits(p.slug, btn.delta);
                                setProducts((prev) =>
                                  prev.map((row) =>
                                    row.slug === p.slug
                                      ? {
                                          ...row,
                                          stockUnits: Math.max(
                                            0,
                                            (row.stockUnits ?? 0) + btn.delta
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="rounded border border-gray-300 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 hover:bg-gray-50"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          {typeof p.stockGrams === "number" ? (
                            <>
                              <span
                                className={`font-medium ${
                                  p.stockGrams <= (p.lowStockAlertGrams ?? 500)
                                    ? "text-red-600"
                                    : "text-gray-700"
                                }`}
                              >
                                {formatGrams(p.stockGrams)}
                              </span>

                              {p.stockGrams <= (p.lowStockAlertGrams ?? 500) && (
                                <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-600">
                                  LOW
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-xs text-gray-400">
                              Not tracked yet
                            </span>
                          )}
                        </div>

                        {/* Reserved: paid orders not yet shipped — held
                            back from Available above so it can't be
                            oversold. Only shown when non-zero to keep
                            the common case (nothing reserved) uncluttered. */}
                        {Boolean(p.reservedGrams) && (
                          <div className="mt-1 flex items-center gap-1">
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700">
                              Reserved: {formatGrams(p.reservedGrams!)}
                            </span>
                          </div>
                        )}

                        <div className="mt-1 flex gap-1">
                          {[
                            { label: "+500g", delta: 500 },
                            { label: "+1kg", delta: 1000 },
                            { label: "-250g", delta: -250 },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              onClick={async () => {
                                await adjustStock(p.slug, btn.delta);
                                setProducts((prev) =>
                                  prev.map((row) =>
                                    row.slug === p.slug
                                      ? {
                                          ...row,
                                          stockGrams: Math.max(
                                            0,
                                            (row.stockGrams ?? 0) + btn.delta
                                          ),
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="rounded border border-gray-300 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 hover:bg-gray-50"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </td>
                  <td className="px-5 py-3 space-x-3">
                    <button
                      onClick={() => openEditor(p, false)}
                      className="font-medium text-[#0B3C8C] hover:underline"
                    >
                      Edit
                    </button>
                    {isTemporarilyHidden(p) && (
                      <button
                        onClick={() => bringBack(p)}
                        className="font-medium text-green-700 hover:underline"
                      >
                        Bring back now
                      </button>
                    )}
                    <button
                      onClick={() => openRemove(p)}
                      className="font-medium text-red-600 hover:underline"
                    >
                      Remove…
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Combos table */}
      {!loading && combos.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-semibold text-gray-700">
            Combos ({filteredCombos.length})
          </h2>
          <div className="mt-4 overflow-x-auto rounded-2xl border border-gray-200 bg-white shadow-sm">
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-gray-600">
                <tr>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Category</th>
                  <th className="px-5 py-3">Price</th>
                  <th className="px-5 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCombos.map((c) => (
                  <tr key={c.slug} className="border-t border-gray-100">
                    <td className="px-5 py-3 font-medium text-gray-800">{c.name}</td>
                    <td className="px-5 py-3 text-gray-600">{c.category}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-1 text-[#0B3C8C]">
                        ₹
                        <input
                          type="number"
                          defaultValue={c.price}
                          onBlur={(e) => updateComboPrice(c, Number(e.target.value))}
                          className="w-24 rounded-lg border border-gray-300 px-2 py-1"
                        />
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <button
                        onClick={() => deleteCombo(c)}
                        className="font-medium text-red-600 hover:underline"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Announce modal — asked after adding a product or changing a price */}
      {announce && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              {announce.kind === "new_product"
                ? "Tell customers about this new product?"
                : "Tell customers about the price change?"}
            </h2>

            <p className="mt-2 text-sm text-gray-600">
              <strong>{announce.name}</strong> is saved. Customers will see it in the bell icon
              on the website
              {announce.kind === "new_product" ? ", plus a New Arrival strip at the top for a week." : "."}
            </p>

            {announce.kind === "price_change" && (
              <div className="mt-4 rounded-xl border border-gray-200 p-4 text-sm">
                {announce.changes.map((c) => (
                  <div key={c.weight} className="flex justify-between py-0.5">
                    <span>{c.weight}</span>
                    <span>
                      <span className="text-gray-400 line-through">₹{c.oldPrice}</span>{" "}
                      <strong className={c.newPrice < c.oldPrice ? "text-green-700" : "text-red-700"}>
                        ₹{c.newPrice}
                      </strong>
                    </span>
                  </div>
                ))}
              </div>
            )}

            <label className="mt-4 block text-sm font-medium text-gray-700">
              Extra message (optional)
              <textarea
                value={announceMessage}
                onChange={(e) => setAnnounceMessage(e.target.value)}
                maxLength={300}
                rows={2}
                placeholder={
                  announce.kind === "new_product"
                    ? "e.g. Fresh from our estate — introductory offer this week!"
                    : "e.g. Prices reduced for the festive season."
                }
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
              />
            </label>

            <label className="mt-4 flex items-start gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={announceEmail}
                onChange={(e) => setAnnounceEmail(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Also email every registered customer
                <span className="block text-xs text-gray-500">
                  Sent from your orders address through Resend.
                </span>
              </span>
            </label>

            {announceError && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
                {announceError}
              </p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setAnnounce(null)}
                disabled={announceBusy}
                className="rounded-full border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
              >
                No, skip
              </button>
              <button
                type="button"
                onClick={sendAnnouncement}
                disabled={announceBusy}
                className="rounded-full bg-[#0B3C8C] px-6 py-2 text-sm font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
              >
                {announceBusy ? "Sending…" : "Send alert"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Remove product modal */}
      {removing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              Remove &ldquo;{removing.name}&rdquo;
            </h2>
            <p className="mt-2 text-sm text-gray-500">
              How should this product be removed from the website?
            </p>

            {removeError && (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                ⚠ {removeError}
              </div>
            )}

            {combosUsing(removing.slug).length > 0 && (
              <div className="mt-4 rounded-xl border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                Heads up: this product is part of{" "}
                <strong>
                  {combosUsing(removing.slug)
                    .map((c) => c.name)
                    .join(", ")}
                </strong>
                . Those combos stay on the website — edit them if they should change.
              </div>
            )}

            <div className="mt-5 space-y-3">
              <label
                className={`block cursor-pointer rounded-xl border p-4 ${
                  removeMode === "hide" ? "border-[#0B3C8C] bg-blue-50" : "border-gray-200"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="removeMode"
                    checked={removeMode === "hide"}
                    onChange={() => setRemoveMode("hide")}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <p className="font-semibold text-gray-800">Hide temporarily</p>
                    <p className="text-sm text-gray-500">
                      Customers can&apos;t see or buy it. It comes back by itself on the date you choose — nothing is lost.
                    </p>
                    {removeMode === "hide" && (
                      <div className="mt-3">
                        <label className="text-xs font-medium text-gray-600">
                          Bring it back on
                        </label>
                        <input
                          type="date"
                          min={dateInDays(1)}
                          value={hideUntil}
                          onChange={(e) => setHideUntil(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </label>

              <label
                className={`block cursor-pointer rounded-xl border p-4 ${
                  removeMode === "delete" ? "border-red-500 bg-red-50" : "border-gray-200"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="removeMode"
                    checked={removeMode === "delete"}
                    onChange={() => setRemoveMode("delete")}
                    className="mt-1"
                  />
                  <div className="flex-1">
                    <p className="font-semibold text-gray-800">Delete permanently</p>
                    <p className="text-sm text-gray-500">
                      Removes it for good. This can&apos;t be undone — you&apos;d have to add the product again.
                    </p>
                  </div>
                </div>
              </label>
            </div>

            <div className="mt-8 flex justify-end gap-3">
              <button
                onClick={() => setRemoving(null)}
                disabled={removeBusy}
                className="rounded-full border border-gray-300 px-6 py-2.5 font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmRemove}
                disabled={removeBusy}
                className={`rounded-full px-6 py-2.5 font-semibold text-white disabled:opacity-60 ${
                  removeMode === "delete"
                    ? "bg-red-600 hover:bg-red-700"
                    : "bg-[#0B3C8C] hover:bg-[#082f6a]"
                }`}
              >
                {removeBusy
                  ? "Working…"
                  : removeMode === "delete"
                  ? "Delete permanently"
                  : "Hide product"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit / Add modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-8 shadow-2xl">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              {editingIsNew ? "Add Product" : "Edit Product"}
            </h2>

            {saveError && (
              <div className="mt-4 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                ⚠ {saveError}
              </div>
            )}

            <div className="mt-6 space-y-5">
              {/* Name */}
              <div>
                <label className="text-sm font-medium text-gray-700">Product name *</label>
                <input
                  value={editing.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setEditing((prev) => {
                      if (!prev) return prev;
                      // For a NEW product the web address follows the
                      // name until the admin types their own.
                      const slugFollowsName =
                        editingIsNew &&
                        (prev.slug === "" || prev.slug === slugify(prev.name));
                      return {
                        ...prev,
                        name,
                        slug: slugFollowsName ? slugify(name) : prev.slug,
                      };
                    });
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="e.g. Estate Cardamom"
                />
              </div>

              {/* Slug */}
              <div>
                <label className="text-sm font-medium text-gray-700">
                  Web address (slug) *
                </label>
                <input
                  value={editing.slug}
                  readOnly={!editingIsNew}
                  onChange={(e) =>
                    setEditing({
                      ...editing,
                      slug: e.target.value
                        .toLowerCase()
                        .replace(/\s+/g, "-")
                        .replace(/[^a-z0-9-]/g, ""),
                    })
                  }
                  className={`mt-1 w-full rounded-lg border px-3 py-2 ${
                    editingIsNew ? "border-gray-300" : "border-gray-200 bg-gray-50 text-gray-500"
                  }`}
                />
                <p className="mt-1 text-xs text-gray-400">
                  {editingIsNew
                    ? `Filled in automatically from the name. Final page: /products/${slugify(editing.slug || editing.name) || "…"}`
                    : "The slug can't be changed after a product is created (it's the product's ID)."}
                </p>
              </div>

              {/* Category */}
              <div>
                <label className="text-sm font-medium text-gray-700">Category *</label>
                <select
                  value={newCategoryMode ? "__new__" : editing.category}
                  onChange={(e) => {
                    if (e.target.value === "__new__") {
                      setNewCategoryMode(true);
                      setEditing({ ...editing, category: "" });
                    } else {
                      setNewCategoryMode(false);
                      setEditing({ ...editing, category: e.target.value });
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                >
                  {categoryOptions.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  <option value="__new__">➕ Add a new category…</option>
                </select>

                {newCategoryMode && (
                  <input
                    value={editing.category}
                    onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                    className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2"
                    placeholder="New category name, e.g. Estate Spices"
                  />
                )}
                <p className="mt-1 text-xs text-gray-400">
                  A new category shows up in the website&apos;s product filters automatically. (The homepage category cards are separate.)
                </p>
              </div>

              {/* Descriptions */}
              <div>
                <label className="text-sm font-medium text-gray-700">Short description</label>
                <input
                  value={editing.shortDescription}
                  onChange={(e) => setEditing({ ...editing, shortDescription: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="One line shown on product cards"
                />
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700">Full description</label>
                <textarea
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  rows={4}
                />
              </div>

              <div>
                <label className="text-sm font-medium text-gray-700">
                  Key benefits (one per line)
                </label>
                <textarea
                  value={benefitsText}
                  onChange={(e) => setBenefitsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  rows={4}
                  placeholder={"Rich in Antioxidants\nNaturally Sweet\nHigh Fibre"}
                />
              </div>

              {/* Image */}
              <div>
                <label className="text-sm font-medium text-gray-700">Product image *</label>
                <div className="mt-2 flex items-start gap-4">
                  <div className="h-36 w-24 shrink-0 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                    {editing.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={editing.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center px-1 text-center text-xs text-gray-400">
                        No image yet
                      </div>
                    )}
                  </div>

                  <div className="flex-1">
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleImageFile(file);
                        e.target.value = "";
                      }}
                      className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-full file:border-0 file:bg-[#0B3C8C] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-[#082f6a]"
                    />
                    <p className="mt-2 text-xs text-gray-400">
                      {uploading
                        ? "Uploading… please wait."
                        : "JPG, PNG or WebP. It's resized and compressed automatically before upload. Portrait photos (2:3) look best."}
                    </p>
                    <input
                      value={editing.image}
                      onChange={(e) => setEditing({ ...editing, image: e.target.value })}
                      className="mt-2 w-full rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-500"
                      placeholder="…or paste an existing image path / URL"
                    />
                  </div>
                </div>
              </div>

              {/* Variants */}
              <div>
                <label className="text-sm font-medium text-gray-700">Pack sizes & pricing *</label>
                <p className="mt-1 text-xs text-gray-400">
                  One pack size → stock is counted in pieces (e.g. a jar or bottle). Two or more → stock is counted by weight, so use sizes like 100g, 250g, 1kg or 500ml.
                </p>

                <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3">
                  <label className="flex items-center gap-2 text-sm font-medium text-[#0B3C8C]">
                    <input
                      type="checkbox"
                      checked={autoPricing}
                      onChange={(e) => {
                        setAutoPricing(e.target.checked);
                        if (e.target.checked && editing) {
                          setEditing({
                            ...editing,
                            variants: priceFromBase(editing.variants, manualPacks),
                          });
                        }
                      }}
                    />
                    Auto-calculate other sizes from the 100g price
                  </label>
                  <p className="mt-1 text-xs text-gray-600">
                    Type the 100g price and the 250g, 500g and 1kg prices fill in by weight
                    (250g = 2.5 × the 100g price, 1kg = 10×), rounded to the nearest rupee.
                    You can still type over any size — that size is then left alone.
                  </p>
                  <button
                    type="button"
                    onClick={recalcFromBase}
                    className="mt-2 rounded-full border border-[#0B3C8C] bg-white px-3 py-1 text-xs font-semibold text-[#0B3C8C] hover:bg-blue-100"
                  >
                    Recalculate all sizes from 100g now
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {editing.variants.map((v, i) => (
                    <div key={i} className="flex flex-wrap items-center gap-2">
                      <input
                        value={v.weight}
                        onChange={(e) => updateVariant(i, "weight", e.target.value)}
                        className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                        placeholder="250g"
                      />
                      <span className="text-sm text-gray-500">₹</span>
                      <input
                        type="number"
                        min={0}
                        value={v.price || ""}
                        onChange={(e) => updateVariant(i, "price", e.target.value)}
                        className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                        placeholder="Price"
                      />
                      <span className="text-sm text-gray-500">MRP ₹</span>
                      <input
                        type="number"
                        min={0}
                        value={v.mrp || ""}
                        onChange={(e) => updateVariant(i, "mrp", e.target.value)}
                        className="w-24 rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                        placeholder="MRP"
                      />
                      <button
                        type="button"
                        onClick={() => removeVariant(i)}
                        disabled={editing.variants.length <= 1}
                        className="rounded-full px-2 py-1 text-sm text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-30"
                        aria-label="Remove pack size"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={addVariant}
                  className="mt-3 rounded-full border border-[#0B3C8C] px-4 py-1.5 text-sm font-semibold text-[#0B3C8C] hover:bg-blue-50"
                >
                  + Add pack size
                </button>
              </div>

              {/* Stock */}
              {editing.variants.length === 1 ? (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-gray-700">
                      Current stock (pieces)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editing.stockUnits ?? 0}
                      onChange={(e) =>
                        setEditing({ ...editing, stockUnits: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-700">
                      Low stock alert (pieces)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editing.lowStockAlertUnits ?? 5}
                      onChange={(e) =>
                        setEditing({ ...editing, lowStockAlertUnits: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-sm font-medium text-gray-700">
                      Current stock (grams)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editing.stockGrams ?? 0}
                      onChange={(e) =>
                        setEditing({ ...editing, stockGrams: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                    <p className="mt-1 text-xs text-gray-400">
                      e.g. 5000 = 5 kg. Reduces automatically as orders come in.
                    </p>
                  </div>

                  <div>
                    <label className="text-sm font-medium text-gray-700">
                      Low stock alert (grams)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editing.lowStockAlertGrams ?? 500}
                      onChange={(e) =>
                        setEditing({ ...editing, lowStockAlertGrams: Number(e.target.value) })
                      }
                      className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    />
                  </div>
                </div>
              )}

              {(editing.variants.length === 1
                ? (editing.stockUnits ?? 0)
                : (editing.stockGrams ?? 0)) <= 0 && (
                <div className="rounded-xl border border-yellow-300 bg-yellow-50 px-4 py-3 text-sm text-yellow-800">
                  Heads up: with stock at 0, this product is saved but stays <strong>hidden from customers</strong> until you add stock.
                </div>
              )}

              {/* Badge + flags */}
              <div>
                <label className="text-sm font-medium text-gray-700">Badge (optional)</label>
                <input
                  value={editing.badge ?? ""}
                  onChange={(e) => setEditing({ ...editing, badge: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="e.g. Premium, Popular, New"
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={editing.stock}
                    onChange={(e) => setEditing({ ...editing, stock: e.target.checked })}
                  />
                  In stock (visible to customers)
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={editing.featured}
                    onChange={(e) => setEditing({ ...editing, featured: e.target.checked })}
                  />
                  Featured on homepage
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={editing.bestseller}
                    onChange={(e) => setEditing({ ...editing, bestseller: e.target.checked })}
                  />
                  Best seller
                </label>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={editing.newArrival}
                    onChange={(e) => setEditing({ ...editing, newArrival: e.target.checked })}
                  />
                  New arrival
                </label>
              </div>
            </div>

            <div className="mt-8 flex justify-end gap-3">
              <button
                onClick={closeEditor}
                className="rounded-full border border-gray-300 px-6 py-2.5 font-medium text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={saveEditingProduct}
                disabled={saving || uploading}
                className="rounded-full bg-[#0B3C8C] px-6 py-2.5 font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
              >
                {saving ? "Saving…" : uploading ? "Uploading image…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}