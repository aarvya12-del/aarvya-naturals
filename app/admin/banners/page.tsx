"use client";

import { useEffect, useState } from "react";
import {
  bannerStatus,
  deleteBanner,
  getAllBanners,
  saveBanner,
  todayString,
  type Banner,
  type BannerTheme,
} from "@/lib/banners";
import { uploadBannerImage } from "@/lib/uploadProductImage";
import { BANNER_THEMES, BannerSlide } from "@/components/PromoBanners";

const THEME_KEYS = Object.keys(BANNER_THEMES) as BannerTheme[];

const emptyBanner = (): Omit<Banner, "id"> & { id?: string } => ({
  title: "",
  subtitle: "",
  buttonText: "Shop Now",
  link: "",
  image: "",
  theme: "blue",
  active: true,
  showOnHome: true,
  showOnCombos: false,
  startDate: "",
  endDate: "",
  sortOrder: 0,
});

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code === "permission-denied") {
    return "Firestore refused the save. Make sure you're logged in as the admin and the latest firestore.rules (with the banners block) are published.";
  }
  if (code === "storage/unauthorized") {
    return "Image upload was blocked. Publish storage.rules in Firebase Console → Storage → Rules.";
  }
  if (code.startsWith("storage/")) {
    return `Image upload failed (${code}). Check that Firebase Storage is enabled.`;
  }
  return err instanceof Error && err.message ? err.message : "Something went wrong.";
}

const STATUS_STYLES: Record<string, string> = {
  Live: "bg-green-100 text-green-800",
  Scheduled: "bg-blue-100 text-blue-800",
  Expired: "bg-gray-200 text-gray-600",
  Hidden: "bg-amber-100 text-amber-800",
};

export default function AdminBannersPage() {
  const [banners, setBanners] = useState<Banner[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<(Omit<Banner, "id"> & { id?: string }) | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setBanners(await getAllBanners());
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

  async function handleImage(file: File) {
    if (!editing) return;
    setError(null);
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file (JPG, PNG or WebP).");
      return;
    }
    setUploading(true);
    try {
      const url = await uploadBannerImage(file, editing.title || "banner");
      setEditing((prev) => (prev ? { ...prev, image: url } : prev));
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    if (!editing) return;
    setError(null);

    if (!editing.title.trim()) {
      setError("Please enter a headline for the banner.");
      return;
    }
    const link = (editing.link ?? "").trim();
    if (link && !link.startsWith("/") && !/^https?:\/\//i.test(link)) {
      setError("The link must start with / (a page on your site) or https://.");
      return;
    }
    if (editing.startDate && editing.endDate && editing.endDate < editing.startDate) {
      setError("The end date can't be before the start date.");
      return;
    }
    if (!editing.showOnHome && !editing.showOnCombos) {
      setError("Choose at least one place to show the banner (Home or Combo Offers).");
      return;
    }

    setSaving(true);
    try {
      await saveBanner({
        ...editing,
        title: editing.title.trim(),
        subtitle: (editing.subtitle ?? "").trim(),
        buttonText: (editing.buttonText ?? "").trim(),
        link,
        sortOrder: Number(editing.sortOrder) || 0,
      });
      setNotice(`✓ "${editing.title.trim()}" saved. It appears on the website within a minute.`);
      setEditing(null);
      await load();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(b: Banner) {
    try {
      await saveBanner({ ...b, active: !b.active });
      await load();
    } catch (err) {
      setError(describeError(err));
    }
  }

  async function remove(b: Banner) {
    if (!confirm(`Delete the banner "${b.title}"? This can't be undone.`)) return;
    try {
      await deleteBanner(b.id);
      setBanners((prev) => prev.filter((x) => x.id !== b.id));
      setNotice(`"${b.title}" was deleted.`);
    } catch (err) {
      setError(describeError(err));
    }
  }

  const today = todayString();

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0B3C8C]">Banners</h1>
          <p className="text-sm text-gray-500">
            Announce combos and offers on the homepage and Combo Offers page.
          </p>
        </div>
        <button
          onClick={() => {
            setError(null);
            setEditing(emptyBanner());
          }}
          className="rounded-full bg-[#0B3C8C] px-5 py-2.5 font-semibold text-white hover:bg-[#082f6a]"
        >
          + New banner
        </button>
      </div>

      {notice && (
        <div className="mt-4 flex items-center justify-between rounded-xl bg-green-50 px-4 py-3 text-sm text-green-800">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="ml-4 text-lg leading-none">×</button>
        </div>
      )}
      {error && !editing && (
        <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {loading ? (
        <p className="mt-8 text-gray-500">Loading…</p>
      ) : banners.length === 0 ? (
        <p className="mt-8 rounded-2xl border border-dashed border-gray-300 p-10 text-center text-gray-500">
          No banners yet. Click &ldquo;+ New banner&rdquo; to announce an offer.
        </p>
      ) : (
        <div className="mt-6 space-y-3">
          {banners.map((b) => {
            const status = bannerStatus(b, today);
            return (
              <div
                key={b.id}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-gray-900">{b.title}</span>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_STYLES[status]}`}>
                      {status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {[b.showOnHome && "Home", b.showOnCombos && "Combo Offers"].filter(Boolean).join(" + ")}
                    {b.startDate ? ` · from ${b.startDate}` : ""}
                    {b.endDate ? ` · until ${b.endDate}` : ""}
                  </p>
                </div>

                <button
                  onClick={() => toggleActive(b)}
                  className="rounded-full border border-gray-300 px-4 py-1.5 text-sm hover:bg-gray-50"
                >
                  {b.active ? "Hide" : "Show"}
                </button>
                <button
                  onClick={() => {
                    setError(null);
                    setEditing({ ...b });
                  }}
                  className="rounded-full border border-[#0B3C8C] px-4 py-1.5 text-sm font-semibold text-[#0B3C8C] hover:bg-blue-50"
                >
                  Edit
                </button>
                <button
                  onClick={() => remove(b)}
                  className="rounded-full px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                >
                  Delete
                </button>
              </div>
            );
          })}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8">
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              {editing.id ? "Edit banner" : "New banner"}
            </h2>

            <div className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-gray-700">
                Headline *
                <input
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="e.g. Festive Combo — Save 15%"
                />
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Sub-text
                <input
                  value={editing.subtitle ?? ""}
                  onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  placeholder="e.g. Almonds, cashews and dates in one gift box"
                />
              </label>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-gray-700">
                  Button text
                  <input
                    value={editing.buttonText ?? ""}
                    onChange={(e) => setEditing({ ...editing, buttonText: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Link
                  <input
                    value={editing.link ?? ""}
                    onChange={(e) => setEditing({ ...editing, link: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                    placeholder="/combo-offers/festive-box"
                  />
                </label>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700">Background</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <label className="cursor-pointer rounded-full border border-[#0B3C8C] px-4 py-1.5 text-sm font-semibold text-[#0B3C8C] hover:bg-blue-50">
                    {uploading ? "Uploading…" : editing.image ? "Change image" : "Upload image"}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={uploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleImage(f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {editing.image && (
                    <button
                      type="button"
                      onClick={() => setEditing({ ...editing, image: "" })}
                      className="text-sm text-red-600 hover:underline"
                    >
                      Remove image
                    </button>
                  )}
                  <span className="text-xs text-gray-500">
                    Optional — without an image a colour is used.
                  </span>
                </div>
                <input
                  value={editing.image ?? ""}
                  onChange={(e) => setEditing({ ...editing, image: e.target.value.trim() })}
                  className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder="…or paste an image path, e.g. /images/banners/diwali.jpg"
                />

                <div className="mt-3 flex flex-wrap gap-2">
                  {THEME_KEYS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setEditing({ ...editing, theme: t })}
                      className={`rounded-full border px-3 py-1 text-sm ${
                        editing.theme === t
                          ? "border-[#0B3C8C] bg-blue-50 font-semibold text-[#0B3C8C]"
                          : "border-gray-300 text-gray-600"
                      }`}
                    >
                      {BANNER_THEMES[t].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block text-sm font-medium text-gray-700">
                  Start date
                  <input
                    type="date"
                    value={editing.startDate ?? ""}
                    onChange={(e) => setEditing({ ...editing, startDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  End date
                  <input
                    type="date"
                    value={editing.endDate ?? ""}
                    onChange={(e) => setEditing({ ...editing, endDate: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-gray-700">
                  Order (1 = first)
                  <input
                    type="number"
                    value={editing.sortOrder}
                    onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
              </div>

              <div className="flex flex-wrap gap-5 text-sm text-gray-700">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.showOnHome}
                    onChange={(e) => setEditing({ ...editing, showOnHome: e.target.checked })}
                  />
                  Show on Home
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.showOnCombos}
                    onChange={(e) => setEditing({ ...editing, showOnCombos: e.target.checked })}
                  />
                  Show on Combo Offers
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  />
                  Active
                </label>
              </div>

              <div>
                <p className="mb-1 text-sm font-medium text-gray-700">Preview</p>
                <BannerSlide
                  preview
                  banner={{
                    title: editing.title || "Your headline",
                    subtitle: editing.subtitle,
                    buttonText: editing.buttonText,
                    link: editing.link,
                    image: editing.image,
                    theme: editing.theme,
                  }}
                />
              </div>
            </div>

            {error && (
              <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
            )}

            <div className="mt-6 flex justify-end gap-3">
              <button
                onClick={() => setEditing(null)}
                disabled={saving}
                className="rounded-full border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={save}
                disabled={saving || uploading}
                className="rounded-full bg-[#0B3C8C] px-6 py-2 text-sm font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
              >
                {saving ? "Saving…" : "Save banner"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
