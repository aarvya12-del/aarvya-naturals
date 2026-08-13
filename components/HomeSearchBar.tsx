"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "@/components/Icons";

export default function HomeSearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const trimmed = query.trim();
    router.push(
      trimmed ? `/products?search=${encodeURIComponent(trimmed)}` : "/products"
    );
  }

  return (
    <section className="bg-white px-4 py-6 md:px-6 md:py-10">
      <form
        onSubmit={handleSubmit}
        className="mx-auto flex max-w-2xl items-center gap-2 rounded-full border border-gray-200 bg-white p-1.5 shadow-sm transition focus-within:border-[#0B3C8C] focus-within:shadow-md md:p-2"
      >
        <Search size={20} className="ml-3 shrink-0 text-gray-400" />

        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for almonds, seeds, honey, combos..."
          className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-sm text-gray-800 outline-none placeholder:text-gray-400 md:text-base"
        />

        <button
          type="submit"
          className="shrink-0 rounded-full bg-[#0B3C8C] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#082F6D] md:px-7"
        >
          Search
        </button>
      </form>
    </section>
  );
}
