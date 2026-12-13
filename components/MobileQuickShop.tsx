import Image from "next/image";
import Link from "next/link";
import { getAllProductsFromFirestore } from "@/lib/firestoreProducts";
import { getActiveCategories, getCategoryRenames } from "@/lib/categories";

const QUICK_CATEGORIES: {
  key?: string; // the built-in category name this tile filters by
  image: string;
  title: string;
  href: string;
}[] = [
  {
    key: "Dry Fruits",
    image: "/images/categories/dry-fruits.png",
    title: "Dry Fruits",
    href: "/products?category=Dry%20Fruits",
  },
  {
    key: "Seeds",
    image: "/images/categories/healthy-seeds.png",
    title: "Seeds",
    href: "/products?category=Seeds",
  },
  {
    key: "Healthy Snacks",
    image: "/images/categories/healthy-snacks.png",
    title: "Snacks",
    href: "/products?category=Healthy%20Snacks",
  },
  {
    image: "/images/categories/combo-offers.png",
    title: "Combos",
    href: "/combo-offers",
  },
  {
    key: "Honey Collection",
    image: "/images/categories/honey-collection.png",
    title: "Honey",
    href: "/products?category=Honey%20Collection",
  },
  {
    image: "/images/categories/red-wine.png",
    title: "Wine",
    href: "/products/non-alcoholic-red-wine",
  },
];

export default async function MobileQuickShop() {
  const allProducts = await getAllProductsFromFirestore();

  // Categories created in Admin > Categories are added after the built-in ones.
  const custom = await getActiveCategories();

  // Built-in categories renamed in Admin > Categories keep working.
  const renames = await getCategoryRenames();
  const builtIn = QUICK_CATEGORIES.map((c) => {
    const renamed = c.key ? renames[c.key] : undefined;
    return renamed
      ? { ...c, title: renamed, href: "/products?category=" + encodeURIComponent(renamed) }
      : c;
  });

  const quickCategories = [
    ...builtIn,
    ...custom.map((c) => ({
      image: c.image as string,
      title: c.name,
      href: "/products?category=" + encodeURIComponent(c.name),
    })),
  ];

  const bestSellers = allProducts
    .filter((p) => (p.bestseller || p.featured) && p.stock !== false)
    .slice(0, 8);

  return (
    <section className="bg-white pb-2 pt-4 md:hidden">

      {/* Shop by Category */}
      <div className="px-4">
        <h2 className="text-sm font-bold text-gray-800">Shop by Category</h2>

        <div className="mt-3 grid grid-cols-4 gap-x-2 gap-y-4">
          {quickCategories.map((cat) => (
            <Link
              key={cat.title}
              href={cat.href}
              className="flex flex-col items-center gap-1.5"
            >
              <div className="relative h-14 w-14 overflow-hidden rounded-full bg-gray-50 ring-1 ring-gray-100">
                <Image
                  src={cat.image}
                  alt={cat.title}
                  fill
                  sizes="56px"
                  className="object-cover"
                />
              </div>
              <span className="text-center text-[11px] text-gray-600">
                {cat.title}
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Best Sellers */}
      {bestSellers.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between px-4">
            <h2 className="text-sm font-bold text-gray-800">Best Sellers</h2>
            <Link href="/products" className="text-xs font-semibold text-[#0B3C8C]">
              See all
            </Link>
          </div>

          <div className="mt-3 flex gap-3 overflow-x-auto px-4 pb-2">
            {bestSellers.map((product) => (
              <Link
                key={product.slug}
                href={`/products/${product.slug}?category=${encodeURIComponent(product.category)}`}
                className="w-[110px] shrink-0 overflow-hidden rounded-xl border border-gray-100 bg-white"
              >
                <div className="relative h-24 w-full bg-gray-50">
                  <Image
                    src={product.image}
                    alt={product.name}
                    fill
                    sizes="110px"
                    className="object-cover"
                  />
                </div>
                <div className="p-2">
                  <p className="truncate text-[11px] font-medium text-gray-800">
                    {product.name}
                  </p>
                  <p className="mt-0.5 text-[11px] font-bold text-green-700">
                    ₹{product.variants[0]?.price}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
