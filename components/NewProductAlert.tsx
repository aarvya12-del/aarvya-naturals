"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  subscribeToAnnouncements,
  type Announcement,
} from "@/lib/announcements";

const DAYS_VISIBLE = 7;
const MAX_SHOWN = 5; // most recent new products to rotate through
const ROTATE_MS = 4000;
const dismissedKey = (id: string) => `aarvya_alert_dismissed_${id}`;

function isDismissed(id: string): boolean {
  try {
    return localStorage.getItem(dismissedKey(id)) === "1";
  } catch {
    return false;
  }
}

// Slim strip at the very top of the site, shown to EVERYONE (guests
// included) for a week after a new product is announced from the admin
// panel. If several products were added, the strip rotates through them
// (newest first). The × hides the strip for the products currently in it;
// a product added later brings it back.
export default function NewProductAlert() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [pos, setPos] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    return subscribeToAnnouncements(30, (all) => {
      const cutoff = Date.now() - DAYS_VISIBLE * 86400000;
      const fresh = all
        .filter(
          (n) => n.kind === "new_product" && n.createdAt > cutoff && !isDismissed(n.id)
        )
        .slice(0, MAX_SHOWN);
      setItems(fresh);
    });
  }, []);

  const count = items.length;

  useEffect(() => {
    if (count < 2 || paused) return;
    const t = setInterval(() => setPos((p) => (p + 1) % count), ROTATE_MS);
    return () => clearInterval(t);
  }, [count, paused]);

  if (count === 0) return null;

  const current = items[pos % count];

  function dismiss() {
    for (const n of items) {
      try {
        localStorage.setItem(dismissedKey(n.id), "1");
      } catch {
        // ignore — it will simply reappear next visit
      }
    }
    setItems([]);
  }

  return (
    <div
      className="flex items-center justify-center gap-3 bg-[#C9A227] px-4 py-2 text-center text-sm font-semibold text-white"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <Link
        key={current.id}
        href={`/products/${current.productSlug}`}
        className="hover:underline"
      >
        🆕 New arrival: {current.productName} — tap to take a look
      </Link>

      {count > 1 && (
        <span className="hidden items-center gap-1 sm:flex" aria-hidden="true">
          {items.map((n, i) => (
            <span
              key={n.id}
              className={`h-1.5 w-1.5 rounded-full ${
                i === pos % count ? "bg-white" : "bg-white/40"
              }`}
            />
          ))}
        </span>
      )}

      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="shrink-0 rounded-full px-2 text-lg leading-none hover:bg-white/20"
      >
        ×
      </button>
    </div>
  );
}
