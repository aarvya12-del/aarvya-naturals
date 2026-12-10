"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useAuth } from "@/context/AuthContext";
import {
  subscribeToAnnouncements,
  timeAgo,
  type Announcement,
} from "@/lib/announcements";

const seenKey = (uid: string) => `aarvya_notifs_seen_${uid}`;

function readSeen(uid: string): number {
  try {
    return Number(localStorage.getItem(seenKey(uid)) || 0);
  } catch {
    return 0;
  }
}

function writeSeen(uid: string, ms: number) {
  try {
    localStorage.setItem(seenKey(uid), String(ms));
  } catch {
    // private mode etc. — the badge just won't persist
  }
}

// Bell shown in the navbar for logged-in customers only: new products
// and price changes announced from the admin panel.
export default function NotificationBell() {
  const { user } = useAuth();
  const uid = user?.uid;

  const [items, setItems] = useState<Announcement[]>([]);
  const [seenAt, setSeenAt] = useState(0);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!uid) return;

    // A first-time visitor shouldn't see a badge for the whole back
    // catalogue of old announcements — start the clock "now" for them
    // minus a week, so only genuinely recent updates count as unread.
    const stored = readSeen(uid);
    setSeenAt(stored || Date.now() - 7 * 86400000);

    return subscribeToAnnouncements(20, setItems);
  }, [uid]);

  useEffect(() => {
    function onDown(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!uid) return null;

  const unread = items.filter((n) => n.createdAt > seenAt).length;

  function toggle() {
    const next = !open;
    setOpen(next);

    // Opening the list counts as reading it. The badge clears the
    // next time the panel is opened/closed, so the "new" dots inside
    // stay visible while it's open.
    if (!next && items.length > 0 && uid) {
      const latest = Math.max(...items.map((n) => n.createdAt));
      writeSeen(uid, latest);
      setSeenAt(latest);
    }
  }

  function closeAndMarkSeen() {
    setOpen(false);
    if (items.length > 0 && uid) {
      const latest = Math.max(...items.map((n) => n.createdAt));
      writeSeen(uid, latest);
      setSeenAt(latest);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-label={unread > 0 ? `${unread} new updates` : "Updates"}
        className="relative flex h-11 w-11 items-center justify-center rounded-full border border-[#0B3C8C]/70 text-[#0B3C8C] transition hover:border-[#0B3C8C] hover:bg-blue-50 sm:h-12 sm:w-12"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>

        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-24 z-[60] max-h-[70vh] overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-2xl sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-3 sm:w-96">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
            <h3 className="font-bold text-[#0B3C8C]">What&apos;s new</h3>
            <button
              type="button"
              onClick={closeAndMarkSeen}
              className="text-sm text-gray-500 hover:text-black"
            >
              Close
            </button>
          </div>

          {items.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-gray-500">
              No updates yet. New products and price changes will show up here.
            </p>
          ) : (
            <ul>
              {items.map((n) => {
                const isNew = n.createdAt > seenAt;
                return (
                  <li key={n.id} className="border-b border-gray-100 last:border-0">
                    <Link
                      href={`/products/${n.productSlug}`}
                      onClick={closeAndMarkSeen}
                      className="flex gap-3 px-5 py-4 transition hover:bg-blue-50"
                    >
                      <span
                        className={`mt-1 inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[11px] font-bold ${
                          n.kind === "new_product"
                            ? "bg-green-100 text-green-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {n.kind === "new_product" ? "NEW" : "PRICE"}
                      </span>

                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="font-semibold text-gray-900">{n.title}</span>
                          {isNew && (
                            <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />
                          )}
                        </span>

                        <span className="mt-0.5 block text-sm text-gray-600">
                          {n.message}
                        </span>

                        {n.kind === "price_change" && n.changes && n.changes.length > 0 && (
                          <span className="mt-1 block space-y-0.5 text-sm">
                            {n.changes.map((c) => (
                              <span key={c.weight} className="block">
                                <span className="text-gray-500">{c.weight}:</span>{" "}
                                <span className="text-gray-400 line-through">₹{c.oldPrice}</span>{" "}
                                <span
                                  className={`font-semibold ${
                                    c.newPrice < c.oldPrice ? "text-green-700" : "text-red-700"
                                  }`}
                                >
                                  ₹{c.newPrice}
                                </span>
                              </span>
                            ))}
                          </span>
                        )}

                        <span className="mt-1 block text-xs text-gray-400">
                          {timeAgo(n.createdAt)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
