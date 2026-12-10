import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import type { Product } from "@/types/product";
import type { ComboProduct } from "@/data/comboProducts";

const PRODUCTS_COLLECTION = "products";
const COMBOS_COLLECTION = "combos";

// ---------- PRODUCTS ----------

// Today's date (YYYY-MM-DD) in India, wherever the server happens to run.
export function todayIST(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

// "Hide temporarily" stores the date the product should come back on.
// It stays hidden until that date arrives, then reappears by itself.
export function isTemporarilyHidden(
  product: Pick<Product, "hiddenUntil">,
  today = todayIST()
): boolean {
  return !!product.hiddenUntil && product.hiddenUntil > today;
}

// Storefront callers get only products customers may see. The admin
// panel passes { includeHidden: true } to see everything.
export async function getAllProductsFromFirestore(
  options: { includeHidden?: boolean } = {}
): Promise<Product[]> {
  const snap = await getDocs(collection(db, PRODUCTS_COLLECTION));
  const all = snap.docs.map((d) => d.data() as Product);
  return options.includeHidden ? all : all.filter((p) => !isTemporarilyHidden(p));
}

export async function getProductBySlug(
  slug: string,
  options: { includeHidden?: boolean } = {}
): Promise<Product | null> {
  const snap = await getDoc(doc(db, PRODUCTS_COLLECTION, slug));
  if (!snap.exists()) return null;

  const product = snap.data() as Product;
  if (!options.includeHidden && isTemporarilyHidden(product)) return null;

  return product;
}

// Uses the product's slug as the Firestore document ID, so re-running
// migration or re-saving an edit never creates duplicates.
export async function saveProductToFirestore(product: Product) {
  await setDoc(doc(db, PRODUCTS_COLLECTION, product.slug), product);
}

export async function updateProductInFirestore(
  slug: string,
  changes: Partial<Product>
) {
  await updateDoc(doc(db, PRODUCTS_COLLECTION, slug), changes);
}

export async function deleteProductFromFirestore(slug: string) {
  await deleteDoc(doc(db, PRODUCTS_COLLECTION, slug));
}

// ---------- COMBOS ----------

export async function getAllCombosFromFirestore(): Promise<ComboProduct[]> {
  const snap = await getDocs(collection(db, COMBOS_COLLECTION));
  return snap.docs.map((d) => d.data() as ComboProduct);
}

export async function getComboBySlug(slug: string): Promise<ComboProduct | null> {
  const snap = await getDoc(doc(db, COMBOS_COLLECTION, slug));
  return snap.exists() ? (snap.data() as ComboProduct) : null;
}

export async function saveComboToFirestore(combo: ComboProduct) {
  await setDoc(doc(db, COMBOS_COLLECTION, combo.slug), combo);
}

export async function updateComboInFirestore(
  slug: string,
  changes: Partial<ComboProduct>
) {
  await updateDoc(doc(db, COMBOS_COLLECTION, slug), changes);
}

export async function deleteComboFromFirestore(slug: string) {
  await deleteDoc(doc(db, COMBOS_COLLECTION, slug));
}
