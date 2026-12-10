import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { getAllProductsFromFirestore } from "@/lib/firestoreProducts";

/**
 * A category created from Admin → Categories. It gives you a card on
 * the homepage and a ready-made choice in the "Add Product" form.
 * `name` is exactly the text stored on each product's `category`, so
 * the website's filters line up with it.
 */
export interface Category {
  id: string; // slug of the name
  name: string;
  description?: string;
  image?: string;
  active: boolean; // show the card on the homepage
  sortOrder: number;
}

const CATEGORIES_COLLECTION = "categories";

// The categories that come with the website. They can be renamed and their
// products moved around, but not deleted.
export const BUILT_IN_CATEGORIES = [
  "Dry Fruits",
  "Flavoured Nuts",
  "Seeds",
  "Honey Collection",
  "Dates",
  "Healthy Snacks",
  "Healthy Essentials",
];

// Renames of built-in categories are kept in one small document
// (id "_renames") inside the same collection: { "Dry Fruits": "Nuts" }.
// Documents whose id starts with "_" are never treated as categories.
const RENAMES_DOC = "_renames";

export const slugifyName = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export async function getAllCategories(): Promise<Category[]> {
  const snap = await getDocs(collection(db, CATEGORIES_COLLECTION));
  return snap.docs
    .filter((d) => !d.id.startsWith("_"))
    .map((d) => ({ ...(d.data() as Omit<Category, "id">), id: d.id }))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

// For the public homepage: only switched-on categories that have an
// image, and never let a Firestore hiccup take the homepage down.
export async function getActiveCategories(): Promise<Category[]> {
  try {
    const all = await getAllCategories();
    return all.filter((c) => c.active && c.image);
  } catch {
    return [];
  }
}

export async function saveCategory(category: Category) {
  // Firestore rejects `undefined` — the JSON round-trip drops it.
  const clean = JSON.parse(JSON.stringify(category));
  await setDoc(doc(db, CATEGORIES_COLLECTION, category.id), clean);
}

export async function deleteCategory(id: string) {
  await deleteDoc(doc(db, CATEGORIES_COLLECTION, id));
}


// ---------- Renaming & moving products ----------

export type CategoryRenames = Record<string, string>; // built-in name → new name

// Never throws: a problem here must not take the homepage down.
export async function getCategoryRenames(): Promise<CategoryRenames> {
  try {
    const snap = await getDoc(doc(db, CATEGORIES_COLLECTION, RENAMES_DOC));
    const map = snap.exists() ? (snap.data() as { map?: CategoryRenames }).map : undefined;
    return map && typeof map === "object" ? map : {};
  } catch {
    return {};
  }
}

async function saveCategoryRenames(map: CategoryRenames) {
  await setDoc(doc(db, CATEGORIES_COLLECTION, RENAMES_DOC), { map });
}

// Move products to another category: only each product's `category`
// text changes, nothing else about the product.
export async function moveProductsToCategory(slugs: string[], target: string) {
  const name = target.trim();
  if (!name) throw new Error("Please choose the category to move the products to.");

  for (let i = 0; i < slugs.length; i += 400) {
    const batch = writeBatch(db);
    for (const slug of slugs.slice(i, i + 400)) {
      batch.update(doc(db, "products", slug), { category: name });
    }
    await batch.commit();
  }
}

/**
 * Rename a category everywhere: every product in it, the homepage card
 * (custom categories) or the built-in card's title and link, and the
 * website's product filters (they read the product's category).
 * Returns how many products were updated.
 */
export async function renameCategory(from: string, to: string): Promise<number> {
  const oldName = from.trim();
  const newName = to.trim();
  if (!newName) throw new Error("Please type the new name.");
  if (oldName === newName) throw new Error("That is already the name.");

  // 1. Products
  const products = await getAllProductsFromFirestore({ includeHidden: true });
  const slugs = products.filter((p) => p.category === oldName).map((p) => p.slug);
  await moveProductsToCategory(slugs, newName);

  // 2. A custom category's own card (image, description, order)
  const custom = await getAllCategories();
  const oldCard = custom.find((c) => c.name === oldName);
  if (oldCard) {
    const newId = slugifyName(newName);
    const target = custom.find((c) => c.id === newId);
    if (!target) {
      await saveCategory({ ...oldCard, id: newId, name: newName });
    }
    if (oldCard.id !== newId) await deleteCategory(oldCard.id);
    else if (target) await updateDoc(doc(db, CATEGORIES_COLLECTION, newId), { name: newName });
  }

  // 3. A built-in category's card title and link
  const renames = await getCategoryRenames();
  const key =
    Object.keys(renames).find((k) => renames[k] === oldName) ??
    (BUILT_IN_CATEGORIES.includes(oldName) ? oldName : null);
  if (key) {
    const next = { ...renames };
    if (newName === key) delete next[key];
    else next[key] = newName;
    await saveCategoryRenames(next);
  }

  return slugs.length;
}
