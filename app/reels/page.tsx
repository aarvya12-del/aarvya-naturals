import type { Metadata } from "next";
import ReelsSection from "@/components/ReelsSection";

export const metadata: Metadata = {
  title: "Reels | Aarvya Naturals on Instagram",
  description:
    "Watch the latest reels from Aarvya Naturals — fresh dry fruits, seeds, honey and healthy snacks, straight from our Instagram.",
  alternates: {
    canonical: "/reels",
  },
};

export default function ReelsPage() {
  return (
    <main className="min-h-screen bg-[#FDFBF7]">
      <ReelsSection className="px-4 py-14 sm:px-6" />
    </main>
  );
}
