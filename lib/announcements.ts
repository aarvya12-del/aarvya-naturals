import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from "firebase/firestore";
import { db } from "@/lib/firebase";

// Site-wide updates shown in the navbar bell and the "new product"
// strip. Written ONLY by /api/admin/announce (Admin > Products asks
// whether to send one after adding a product or changing a price);
// readable by everyone, since new products and prices are public.

export type PriceChange = {
  weight: string;
  oldPrice: number;
  newPrice: number;
};

export type Announcement = {
  id: string;
  kind: "new_product" | "price_change";
  title: string;
  message: string;
  productSlug: string;
  productName: string;
  image?: string;
  changes?: PriceChange[];
  createdAt: number; // ms since epoch
};

export const ANNOUNCEMENTS_COLLECTION = "announcements";

export function subscribeToAnnouncements(
  max: number,
  onData: (items: Announcement[]) => void
): () => void {
  const q = query(
    collection(db, ANNOUNCEMENTS_COLLECTION),
    orderBy("createdAt", "desc"),
    limit(max)
  );

  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Announcement, "id">) }))
      );
    },
    (err) => {
      // Never let a notifications problem break the page — and keep it
      // out of the red error overlay (console.warn, not console.error).
      console.warn("Announcements unavailable:", (err as { code?: string })?.code ?? err);
      onData([]);
    }
  );
}

export function timeAgo(ms: number): string {
  const diff = Date.now() - ms;
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(ms).toLocaleDateString("en-IN");
}
