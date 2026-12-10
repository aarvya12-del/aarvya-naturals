import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// Instagram reels / posts shown in the "Watch our reels" section.
// Managed in Admin → Reels: paste the Instagram link, that's all.
// The video itself stays on Instagram and is shown through Instagram's
// own embed — nothing is uploaded or stored here except the link.

export interface Reel {
  id: string;
  shortcode: string; // the part after /reel/ in the Instagram link
  kind: "reel" | "p" | "tv";
  caption?: string;
  active: boolean;
  sortOrder: number; // lower numbers show first
  createdAt: number; // ms since epoch
}

const REELS_COLLECTION = "reels";

/**
 * Pulls the type and shortcode out of an Instagram link, e.g.
 *   https://www.instagram.com/reel/Cxyz123AbCd/?igsh=abc  ->  reel, Cxyz123AbCd
 * Returns null if it doesn't look like a public Instagram post/reel link.
 */
export function parseInstagramUrl(
  raw: string
): { kind: Reel["kind"]; shortcode: string } | null {
  const match = raw
    .trim()
    .match(/instagram\.com\/(?:[A-Za-z0-9_.]+\/)?(reels?|p|tv)\/([A-Za-z0-9_-]{5,})/i);

  if (!match) return null;

  const type = match[1].toLowerCase();
  const kind: Reel["kind"] = type === "p" ? "p" : type === "tv" ? "tv" : "reel";

  return { kind, shortcode: match[2] };
}

export function instagramEmbedUrl(reel: Pick<Reel, "kind" | "shortcode">): string {
  return `https://www.instagram.com/${reel.kind}/${reel.shortcode}/embed`;
}

export function instagramPageUrl(reel: Pick<Reel, "kind" | "shortcode">): string {
  return `https://www.instagram.com/${reel.kind}/${reel.shortcode}/`;
}

export async function getAllReels(): Promise<Reel[]> {
  const snap = await getDocs(collection(db, REELS_COLLECTION));
  return snap.docs
    .map((d) => ({ ...(d.data() as Omit<Reel, "id">), id: d.id }))
    .sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        (b.createdAt ?? 0) - (a.createdAt ?? 0)
    );
}

// Storefront: only switched-on reels, and never let a Firestore
// hiccup take a page down.
export async function getActiveReels(): Promise<Reel[]> {
  try {
    return (await getAllReels()).filter((r) => r.active);
  } catch {
    return [];
  }
}

export async function addReel(input: {
  kind: Reel["kind"];
  shortcode: string;
  caption: string;
}): Promise<string> {
  const data = {
    kind: input.kind,
    shortcode: input.shortcode,
    caption: input.caption.trim(),
    active: true,
    sortOrder: 0,
    createdAt: Date.now(),
  };
  const created = await addDoc(collection(db, REELS_COLLECTION), data);
  return created.id;
}

export async function saveReel(reel: Reel) {
  const { id, ...rest } = reel;
  await setDoc(doc(db, REELS_COLLECTION, id), JSON.parse(JSON.stringify(rest)));
}

export async function deleteReel(id: string) {
  await deleteDoc(doc(db, REELS_COLLECTION, id));
}
