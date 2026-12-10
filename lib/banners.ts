import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

export type BannerTheme = "blue" | "gold" | "green" | "maroon";

export interface Banner {
  id: string;
  title: string;
  subtitle?: string;
  buttonText?: string;
  link?: string; // "/combo-offers/some-combo" or a full https:// URL
  image?: string; // optional — without one, a coloured background is used
  theme: BannerTheme;
  active: boolean;
  showOnHome: boolean;
  showOnCombos: boolean;
  startDate?: string; // "YYYY-MM-DD", optional
  endDate?: string; // "YYYY-MM-DD", optional (inclusive)
  sortOrder: number; // lower numbers show first
}

const BANNERS_COLLECTION = "banners";

// Today's date as YYYY-MM-DD in the visitor's local time.
export function todayString(): string {
  return new Date().toLocaleDateString("en-CA");
}

export type BannerStatus = "Live" | "Scheduled" | "Expired" | "Hidden";

export function bannerStatus(b: Banner, today = todayString()): BannerStatus {
  if (!b.active) return "Hidden";
  if (b.startDate && b.startDate > today) return "Scheduled";
  if (b.endDate && b.endDate < today) return "Expired";
  return "Live";
}

export async function getAllBanners(): Promise<Banner[]> {
  const snap = await getDocs(collection(db, BANNERS_COLLECTION));
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<Banner, "id">), id: d.id }))
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

// The homepage can render banners in two spots (mobile top / desktop
// under the hero), so keep one short-lived copy in memory instead of
// reading Firestore twice. 60s means a new banner appears within a
// minute for visitors, with no redeploy needed.
let liveCache: { at: number; data: Banner[] } | null = null;
let liveInFlight: Promise<Banner[]> | null = null;

export function clearBannerCache() {
  liveCache = null;
}

export async function getLiveBanners(
  placement: "home" | "combos"
): Promise<Banner[]> {
  const fresh = liveCache !== null && Date.now() - liveCache.at < 60_000;

  if (!fresh) {
    if (!liveInFlight) {
      liveInFlight = getAllBanners()
        .then((all) => {
          liveCache = { at: Date.now(), data: all };
          return all;
        })
        .finally(() => {
          liveInFlight = null;
        });
    }
    await liveInFlight;
  }

  const today = todayString();

  return (liveCache?.data ?? []).filter(
    (b) =>
      bannerStatus(b, today) === "Live" &&
      (placement === "home" ? b.showOnHome : b.showOnCombos)
  );
}

export async function saveBanner(
  banner: Omit<Banner, "id"> & { id?: string }
): Promise<string> {
  const { id, ...rest } = banner;
  // Firestore rejects `undefined` values — JSON round-trip drops them.
  const clean = JSON.parse(JSON.stringify(rest));

  clearBannerCache();

  if (id) {
    await setDoc(doc(db, BANNERS_COLLECTION, id), clean);
    return id;
  }

  const created = await addDoc(collection(db, BANNERS_COLLECTION), clean);
  return created.id;
}

export async function deleteBanner(id: string) {
  clearBannerCache();
  await deleteDoc(doc(db, BANNERS_COLLECTION, id));
}
