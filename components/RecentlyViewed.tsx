"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";

type ViewedItem = {
  slug: string;
  name: string;
  image: string;
  price: number;
};

const STORAGE_KEY = "aarvya-recently-viewed";
const MAX_ITEMS = 8;

export default function RecentlyViewed({ current }: { current: ViewedItem }) {
  const [items, setItems] = useState<ViewedItem[]>([]);

  useEffect(() => {
    let stored: ViewedItem[] = [];

    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    } catch {
      stored = [];
    }

    // Show whatever was already there (minus the product being viewed
    // right now) before we add this visit to the list.
    setItems(
      stored.filter((item) => item.slug !== current.slug).slice(0, MAX_ITEMS)
    );

    // Record this visit: bump it to the front, drop any older
    // duplicate, cap the list so it doesn't grow forever.
    const updated = [
      current,
      ...stored.filter((item) => item.slug !== current.slug),
    ].slice(0, MAX_ITEMS);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Storage full or unavailable (e.g. private browsing) —
      // recently-viewed just won't persist this visit, no big deal.
    }
    // Only re-run when the viewed product actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current.slug]);

  if (items.length === 0) return null;

  return (
    <section className="mt-16">
      <h2 className="mb-6 text-2xl font-bold text-blue-900">
        Recently Viewed
      </h2>

      <div className="flex gap-4 overflow-x-auto pb-2">
        {items.map((item) => (
          <Link
            key={item.slug}
            href={`/products/${item.slug}`}
            className="w-40 shrink-0 rounded-2xl border border-gray-100 bg-white p-3 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
          >
            <div className="relative h-32 w-full overflow-hidden rounded-xl bg-gray-50">
              <Image
                src={item.image}
                alt={item.name}
                fill
                sizes="160px"
                className="object-cover"
              />
            </div>

            <p className="mt-2 text-sm font-semibold text-gray-800 line-clamp-2">
              {item.name}
            </p>

            <p className="text-xs font-bold text-green-700">₹{item.price}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
