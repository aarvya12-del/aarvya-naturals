"use client";

import { useEffect, useState } from "react";
import {
  BUILT_IN_CATEGORIES,
  deleteCategory,
  getAllCategories,
  getCategoryRenames,
  moveProductsToCategory,
  renameCategory,
  saveCategory,
  slugifyName,
  type Category,
  type CategoryRenames,
} from "@/lib/categories";
import { getAllProductsFromFirestore } from "@/lib/firestoreProducts";
import type { Product } from "@/types/product";
import { uploadCategoryImage } from "@/lib/uploadProductImage";

function describeError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? "";
  if (code === "permission-denied") {
    return "Firestore refused the save. Make sure you're logged in as the admin and the latest firestore.rules (with the categories block) are published.";
  }
  if (code === "storage/unauthorized") {
    return "Image upload was blocked. Publish storage.rules in Firebase Console → Storage → Rules.";
  }
  if (code.startsWith("storage/")) {
    return `Image upload failed (${code}). Check that Firebase Storage is enabled.`;
  }
  return err instanceof Error && err.message ? err.message : "Something went wrong.";
}

type Draft = Omit<Category, "id"> & { id?: string };

const emptyDraft = (): Draft => ({
  name: "",
  description: "",
  image: "",
  active: true,
  sortOrder: 0,
});

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [renames, setRenames] = useState<CategoryRenames>({});

  // Rename pop-up
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [renameBusy, setRenameBusy] = useState(false);

  // Move-products pop-up
  const [moving, setMoving] = useState<{
    from: string;
    picked: string[];
    to: string;
    newName: string;
  } | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [cats, prods, ren] = await Promise.all([
        getAllCategories(),
        getAllProductsFromFirestore({ includeHidden: true }),
        getCategoryRenames(),
      ]);
      setCategories(cats);
      setProducts(prods);
      setRenames(ren);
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
      const url = await uploadCategoryImage(file, editing.name || "category");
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

    const name = editing.name.trim();
    if (!name) {
      setError("Please enter the category name.");
      return;
    }
    const id = editing.id || slugifyName(name);
    if (!id) {
      setError("Please use letters or numbers in the category name.");
      return;
    }
    if (!editing.id && categories.some((c) => c.id === id)) {
      setError(`A category called "${name}" already exists.`);
      return;
    }

    setSaving(true);
    try {
      await saveCategory({
        id,
        name,
        description: (editing.description ?? "").trim(),
        image: editing.image ?? "",
        active: editing.active,
        sortOrder: Number(editing.sortOrder) || 0,
      });
      setNotice(
        editing.image
          ? `✓ "${name}" saved. It appears on the homepage within a minute, and is now a choice in the Add Product form.`
          : `✓ "${name}" saved. Add an image for it to show on the homepage. It's already a choice in the Add Product form.`
      );
      setEditing(null);
      await load();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  async function remove(c: Category) {
    if (
      !confirm(
        `Delete the category "${c.name}"? Products already in it keep their category text, only the homepage card is removed.`
      )
    )
      return;
    try {
      await deleteCategory(c.id);
      setCategories((prev) => prev.filter((x) => x.id !== c.id));
      setNotice(`"${c.name}" was deleted.`);
    } catch (err) {
      setError(describeError(err));
    }
  }

  // Every category name the website knows about, with its product count.
  const builtInNames = BUILT_IN_CATEGORIES.map((n) => renames[n] ?? n);
  const allNames = Array.from(
    new Set([
      ...builtInNames,
      ...categories.map((c) => c.name),
      ...products.map((p) => p.category).filter(Boolean),
    ])
  );
  const countOf = (name: string) => products.filter((p) => p.category === name).length;
  const customOf = (name: string) => categories.find((c) => c.name === name);

  async function doRename() {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (!to) {
      setError("Please type the new name.");
      return;
    }
    if (to === renaming.from) {
      setRenaming(null);
      return;
    }
    const exists = allNames.some((n) => n.toLowerCase() === to.toLowerCase() && n !== renaming.from);
    if (
      exists &&
      !confirm(`"${to}" already exists. Everything in "${renaming.from}" will be merged into it. Continue?`)
    )
      return;

    setRenameBusy(true);
    setError(null);
    try {
      const n = await renameCategory(renaming.from, to);
      setNotice(
        `✓ "${renaming.from}" is now "${to}". ${n} product${n === 1 ? "" : "s"} updated. The website shows the new name within a minute.`
      );
      setRenaming(null);
      await load();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setRenameBusy(false);
    }
  }

  async function doMove() {
    if (!moving) return;
    const target = (moving.to === "__new__" ? moving.newName : moving.to).trim();
    if (moving.picked.length === 0) {
      setError("Tick at least one product to move.");
      return;
    }
    if (!target) {
      setError("Please choose where to move them.");
      return;
    }
    if (target === moving.from) {
      setError("Choose a different category to move them to.");
      return;
    }
    setMoveBusy(true);
    setError(null);
    try {
      await moveProductsToCategory(moving.picked, target);
      const n = moving.picked.length;
      setNotice(`✓ Moved ${n} product${n === 1 ? "" : "s"} from "${moving.from}" to "${target}".`);
      setMoving(null);
      await load();
    } catch (err) {
      console.error(err);
      setError(describeError(err));
    } finally {
      setMoveBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#0B3C8C]">Categories</h1>
          <p className="text-sm text-gray-500">
            Rename a category, move products between categories, or add a new one.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setError(null);
              setMoving({ from: allNames[0] ?? "", picked: [], to: "", newName: "" });
            }}
            className="rounded-full border-2 border-[#0B3C8C] px-5 py-2.5 font-semibold text-[#0B3C8C] hover:bg-blue-50"
          >
            ⇄ Move products
          </button>
          <button
            onClick={() => {
              setError(null);
              setEditing(emptyDraft());
            }}
            className="rounded-full bg-[#0B3C8C] px-5 py-2.5 font-semibold text-white hover:bg-[#082f6a]"
          >
            + New category
          </button>
        </div>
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
      ) : (
        <div className="mt-6 space-y-3">
          {allNames.map((name) => {
            const custom = customOf(name);
            const builtIn = builtInNames.includes(name);
            const count = countOf(name);
            return (
              <div
                key={name}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm"
              >
                {custom?.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={custom.image} alt={name} className="h-14 w-14 rounded-xl object-cover" />
                ) : (
                  <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-gray-100 text-center text-[10px] leading-tight text-gray-400">
                    {builtIn ? "Built-in" : "No image"}
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900">{name}</p>
                  <p className="text-xs text-gray-500">
                    {count} product{count === 1 ? "" : "s"}
                    {builtIn
                      ? " · Built-in category"
                      : custom
                      ? custom.active && custom.image
                        ? " · Shown on homepage"
                        : " · Not on homepage"
                      : " · Made in the product form"}
                    {custom?.description ? ` · ${custom.description}` : ""}
                  </p>
                </div>

                <button
                  onClick={() => {
                    setError(null);
                    setRenaming({ from: name, to: name });
                  }}
                  className="rounded-full border border-[#0B3C8C] px-4 py-1.5 text-sm font-semibold text-[#0B3C8C] hover:bg-blue-50"
                >
                  Rename
                </button>
                <button
                  onClick={() => {
                    setError(null);
                    setMoving({ from: name, picked: [], to: "", newName: "" });
                  }}
                  className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Move products
                </button>
                {custom && (
                  <>
                    <button
                      onClick={() => {
                        setError(null);
                        setEditing({ ...custom });
                      }}
                      className="rounded-full border border-gray-300 px-4 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Image &amp; details
                    </button>
                    <button
                      onClick={() => remove(custom)}
                      className="rounded-full px-3 py-1.5 text-sm text-red-600 hover:bg-red-50"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {renaming && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-[#0B3C8C]">Rename category</h2>
            <p className="mt-1 text-sm text-gray-500">
              All {countOf(renaming.from)} product{countOf(renaming.from) === 1 ? "" : "s"} in &ldquo;
              {renaming.from}&rdquo; move to the new name, and the website filters and homepage card
              update too.
            </p>
            <label className="mt-4 block text-sm font-medium text-gray-700">
              New name
              <input
                autoFocus
                value={renaming.to}
                onChange={(e) => setRenaming({ ...renaming, to: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
            {error && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setRenaming(null)}
                disabled={renameBusy}
                className="rounded-full border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={doRename}
                disabled={renameBusy}
                className="rounded-full bg-[#0B3C8C] px-6 py-2 text-sm font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
              >
                {renameBusy ? "Renaming…" : "Rename"}
              </button>
            </div>
          </div>
        </div>
      )}

      {moving && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-[#0B3C8C]">Move products</h2>

            <label className="mt-4 block text-sm font-medium text-gray-700">
              Move from
              <select
                value={moving.from}
                onChange={(e) => setMoving({ ...moving, from: e.target.value, picked: [] })}
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                {allNames.map((n) => (
                  <option key={n} value={n}>
                    {n} ({countOf(n)})
                  </option>
                ))}
              </select>
            </label>

            {(() => {
              const inFrom = products
                .filter((p) => p.category === moving.from)
                .sort((a, b) => a.name.localeCompare(b.name));
              const allPicked = inFrom.length > 0 && moving.picked.length === inFrom.length;
              return (
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-gray-700">Tick the products to move</p>
                    {inFrom.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setMoving({
                            ...moving,
                            picked: allPicked ? [] : inFrom.map((p) => p.slug),
                          })
                        }
                        className="text-xs font-semibold text-[#0B3C8C] hover:underline"
                      >
                        {allPicked ? "Untick all" : "Tick all"}
                      </button>
                    )}
                  </div>
                  <div className="mt-2 max-h-60 space-y-1 overflow-y-auto rounded-lg border border-gray-200 p-2">
                    {inFrom.length === 0 ? (
                      <p className="p-2 text-sm text-gray-500">No products in this category.</p>
                    ) : (
                      inFrom.map((p) => (
                        <label
                          key={p.slug}
                          className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-gray-50"
                        >
                          <input
                            type="checkbox"
                            checked={moving.picked.includes(p.slug)}
                            onChange={(e) =>
                              setMoving({
                                ...moving,
                                picked: e.target.checked
                                  ? [...moving.picked, p.slug]
                                  : moving.picked.filter((x) => x !== p.slug),
                              })
                            }
                          />
                          {p.name}
                        </label>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            <label className="mt-4 block text-sm font-medium text-gray-700">
              Move to
              <select
                value={moving.to}
                onChange={(e) => setMoving({ ...moving, to: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2"
              >
                <option value="">Choose a category…</option>
                {allNames
                  .filter((n) => n !== moving.from)
                  .map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                <option value="__new__">➕ A new category…</option>
              </select>
            </label>
            {moving.to === "__new__" && (
              <input
                value={moving.newName}
                onChange={(e) => setMoving({ ...moving, newName: e.target.value })}
                placeholder="New category name"
                className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2"
              />
            )}

            {error && (
              <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                onClick={() => setMoving(null)}
                disabled={moveBusy}
                className="rounded-full border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={doMove}
                disabled={moveBusy}
                className="rounded-full bg-[#0B3C8C] px-6 py-2 text-sm font-semibold text-white hover:bg-[#082f6a] disabled:opacity-60"
              >
                {moveBusy
                  ? "Moving…"
                  : `Move ${moving.picked.length || ""} product${moving.picked.length === 1 ? "" : "s"}`}
              </button>
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 px-4 py-8">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl sm:p-8">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              {editing.id ? "Edit category" : "New category"}
            </h2>

            <div className="mt-5 space-y-4">
              <label className="block text-sm font-medium text-gray-700">
                Name *
                <input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  disabled={!!editing.id}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 disabled:bg-gray-100"
                  placeholder="e.g. Spices"
                />
                {editing.id && (
                  <span className="mt-1 block text-xs text-gray-500">
                    To change the name, close this and use the Rename button.
                  </span>
                )}
              </label>

              <label className="block text-sm font-medium text-gray-700">
                Short description
                <input
                  value={editing.description ?? ""}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                />
              </label>

              <div>
                <p className="text-sm font-medium text-gray-700">Homepage card image</p>
                <div className="mt-1 flex items-center gap-3">
                  {editing.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={editing.image} alt="" className="h-16 w-16 rounded-xl object-cover" />
                  )}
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
                </div>
                <input
                  value={editing.image ?? ""}
                  onChange={(e) => setEditing({ ...editing, image: e.target.value.trim() })}
                  className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                  placeholder="…or paste an image path, e.g. /images/categories/spices.png"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm font-medium text-gray-700">
                  Order (1 = first)
                  <input
                    type="number"
                    value={editing.sortOrder}
                    onChange={(e) => setEditing({ ...editing, sortOrder: Number(e.target.value) })}
                    className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                  />
                </label>
                <label className="flex items-center gap-2 pt-6 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={editing.active}
                    onChange={(e) => setEditing({ ...editing, active: e.target.checked })}
                  />
                  Show on homepage
                </label>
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
                {saving ? "Saving…" : "Save category"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
