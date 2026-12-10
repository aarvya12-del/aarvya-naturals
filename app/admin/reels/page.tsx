"use client";

import { useEffect, useState } from "react";
import {
  addReel,
  deleteReel,
  getAllReels,
  instagramPageUrl,
  parseInstagramUrl,
  saveReel,
  type Reel,
} from "@/lib/reels";

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code === "permission-denied") {
    return "Firestore refused the save. Log in as the admin and publish the latest firestore.rules (with the reels block) in Firebase Console → Firestore Database → Rules.";
  }
  return err instanceof Error && err.message ? err.message : "Something went wrong.";
}

export default function AdminReelsPage() {
  const [reels, setReels] = useState<Reel[]>([]);
  const [loading, setLoading] = useState(true);
  const [link, setLink] = useState("");
  const [caption, setCaption] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setReels(await getAllReels());
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function add() {
    setError(null);
    setNotice(null);

    const parsed = parseInstagramUrl(link);
    if (!parsed) {
      setError(
        "That doesn't look like an Instagram reel link. Copy it from Instagram (Share → Copy link) — it looks like https://www.instagram.com/reel/XXXXXXXX/"
      );
      return;
    }

    if (reels.some((r) => r.shortcode === parsed.shortcode)) {
      setError("That reel is already in the list.");
      return;
    }

    setAdding(true);
    try {
      await addReel({ ...parsed, caption });
      setLink("");
      setCaption("");
      setNotice("✓ Reel added. It shows on the homepage and the Reels page right away.");
      await load();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setAdding(false);
    }
  }

  async function update(reel: Reel, changes: Partial<Reel>) {
    try {
      const next = { ...reel, ...changes };
      await saveReel(next);
      setReels((prev) => prev.map((r) => (r.id === reel.id ? next : r)));
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function remove(reel: Reel) {
    if (!confirm("Remove this reel from the website? (It stays on Instagram.)")) return;
    try {
      await deleteReel(reel.id);
      setReels((prev) => prev.filter((r) => r.id !== reel.id));
      setNotice("Reel removed from the website.");
    } catch (err) {
      setError(describeError(err));
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold text-[#0B3C8C]">Reels</h1>
      <p className="text-sm text-gray-500">
        Show your Instagram reels on the website. Paste a reel link — the video stays on
        Instagram and plays on your site.
      </p>

      {/* Add */}
      <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <h2 className="font-semibold text-gray-900">Add a reel</h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Paste the Instagram link, e.g. https://www.instagram.com/reel/…"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          <input
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            maxLength={120}
            placeholder="Short caption (optional)"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
        </div>

        <p className="mt-2 text-xs text-gray-500">
          On Instagram: open the reel → Share (paper-plane icon) → Copy link. Only public
          reels from a public account can be shown.
        </p>

        <button
          onClick={add}
          disabled={adding || !link.trim()}
          className="mt-4 rounded-full bg-[#0B3C8C] px-6 py-2 text-sm font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
        >
          {adding ? "Adding…" : "Add reel"}
        </button>
      </div>

      {notice && (
        <div className="mt-4 flex items-center justify-between rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="ml-4 text-lg leading-none">×</button>
        </div>
      )}
      {error && (
        <div className="mt-4 flex items-center justify-between rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="ml-4 text-lg leading-none">×</button>
        </div>
      )}

      {/* List */}
      {loading ? (
        <p className="mt-8 text-gray-500">Loading…</p>
      ) : reels.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-gray-300 p-10 text-center text-gray-500">
          No reels yet. Paste a link above to add your first one.
        </p>
      ) : (
        <div className="mt-6 space-y-3">
          {reels.map((reel) => (
            <div
              key={reel.id}
              className="flex flex-wrap items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold text-gray-900">
                    {reel.caption || `Reel ${reel.shortcode}`}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                      reel.active ? "bg-green-100 text-green-800" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {reel.active ? "Live" : "Hidden"}
                  </span>
                </div>
                <a
                  href={instagramPageUrl(reel)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#0B3C8C] hover:underline"
                >
                  Open on Instagram ↗
                </a>
              </div>

              <label className="flex items-center gap-1 text-xs text-gray-600">
                Order
                <input
                  type="number"
                  defaultValue={reel.sortOrder}
                  onBlur={(e) => {
                    const n = Number(e.target.value) || 0;
                    if (n !== reel.sortOrder) update(reel, { sortOrder: n });
                  }}
                  className="w-16 rounded-lg border border-gray-300 px-2 py-1 text-sm"
                />
              </label>

              <button
                onClick={() => update(reel, { active: !reel.active })}
                className="rounded-full border border-gray-300 px-4 py-1.5 text-sm hover:bg-gray-50"
              >
                {reel.active ? "Hide" : "Show"}
              </button>
              <button
                onClick={() => remove(reel)}
                className="rounded-full px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
