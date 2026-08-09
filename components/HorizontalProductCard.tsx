"use client";

import Image from "next/image";
import Link from "next/link";
import WishlistHeartButton from "@/components/WishlistHeartButton";
import type { Product } from "@/types/product";

type Props = {
  product: Product;
};

export default function HorizontalProductCard({ product }: Props) {
  const variant = product.variants[0];

  return (
    <div className="group rounded-3xl border border-gray-200 bg-white shadow-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
      <Link
        href={`/products/${product.slug}?category=${encodeURIComponent(product.category)}`}
        className="block"
      >
        <div className="flex flex-col gap-6 p-5 md:flex-row">
          <div className="relative mx-auto h-44 w-44 shrink-0 overflow-hidden rounded-2xl bg-gray-50">
            <Image
              src={product.image}
              alt={product.name}
              fill
              className="object-cover transition duration-500 group-hover:scale-105"
            />

            {product.badge && (
              <span className="absolute left-2 top-2 rounded-full bg-[#C9A227] px-3 py-1 text-xs font-bold text-white">
                {product.badge}
              </span>
            )}

            <WishlistHeartButton
              slug={product.slug}
              type="product"
            />
          </div>

          <div className="flex flex-1 flex-col">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-2xl font-bold text-[#0B3C8C]">
                  {product.name}
                </h3>

                <p className="mt-2 text-sm text-gray-500">
                  {product.category}
                </p>
              </div>

              <div className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
                ₹{variant.price}
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 text-sm">
              <span className="text-amber-500">★★★★★</span>
              <span className="text-gray-500">(Coming Soon)</span>
            </div>

            <p className="mt-4 text-gray-600">
              {product.shortDescription}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <span className="rounded-full bg-blue-50 px-3 py-1 text-sm text-[#0B3C8C]">
                🌿 Freshly Packed
              </span>

              <span className="rounded-full bg-green-50 px-3 py-1 text-sm text-green-700">
                {variant.weight}
              </span>

              <span className="rounded-full bg-orange-50 px-3 py-1 text-sm text-orange-700">
                Premium Quality
              </span>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <span className="rounded-full bg-[#0B3C8C] px-5 py-3 font-semibold text-white">
                View Details
              </span>

              <span className="rounded-full border border-[#0B3C8C] px-5 py-3 font-semibold text-[#0B3C8C]">
                Add to Cart
              </span>
            </div>
          </div>
        </div>
      </Link>
    </div>
  );
}