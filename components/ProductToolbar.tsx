"use client";

export default function ProductToolbar({
  total = 0,
}: {
  total?: number;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
      <div className="flex-1">
        <input
          type="search"
          placeholder="Search products..."
          className="w-full rounded-xl border border-gray-300 px-4 py-3 outline-none focus:border-[#0B3C8C]"
        />
      </div>

      <div className="flex items-center gap-4">
        <span className="text-sm text-gray-500">
          Showing <strong>{total}</strong> products
        </span>

        <select className="rounded-xl border border-gray-300 px-4 py-3">
          <option>Featured</option>
          <option>Price: Low to High</option>
          <option>Price: High to Low</option>
          <option>Newest</option>
          <option>Best Selling</option>
        </select>
      </div>
    </div>
  );
}