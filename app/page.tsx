import Hero from "@/components/Hero";
import PromoBanners from "@/components/PromoBanners";
import MobileQuickShop from "@/components/MobileQuickShop";
import HomeSearchBar from "@/components/HomeSearchBar";
import Categories from "@/components/Categories";
import FeaturedProducts from "@/components/FeaturedProducts";
import WhyChooseUs from "@/components/WhyChooseUs";
import CustomerReviews from "@/components/CustomerReviews";
import ReelsSection from "@/components/ReelsSection";

// Rebuild the homepage at most once a minute, so new products, categories
// and temporary hides made in the admin panel show up without a redeploy.
export const revalidate = 60;

export default function Home() {
  return (
    <main
      className="min-h-screen transition-colors duration-300"
      style={{
        backgroundColor: "var(--background)",
        color: "var(--foreground)",
      }}
    >
      {/* Offer / combo announcements (managed in Admin → Banners).
          Mobile: very top of the page. Desktop: right under the hero. */}
      <div className="md:hidden">
        <PromoBanners placement="home" />
      </div>

      {/* Mobile-only: categories + best sellers, replaces the big hero banner */}
      <MobileQuickShop />

      {/* Hero — desktop only now */}
      <Hero />

      <div className="hidden md:block">
        <PromoBanners placement="home" />
      </div>

      {/* Search — shows on both mobile and desktop */}
      <HomeSearchBar />

      {/* Shop by Category */}
      <Categories />

      {/* Best Selling Products */}
      <FeaturedProducts />

      {/* Instagram reels added in Admin → Reels (renders nothing if none) */}
      <ReelsSection limit={4} seeAll />

      {/* Why Choose Aarvya Naturals */}
      <WhyChooseUs />

      {/* Customer Reviews */}
      <CustomerReviews />
    </main>
  );
}
