"use client";

import Image from "next/image";
import Link from "next/link";

import TrustBar from "@/components/navbar/TrustBar";
import NavLinks from "@/components/navbar/NavLinks";
import UserMenu from "@/components/navbar/UserMenu";
import NewProductAlert from "@/components/NewProductAlert";

export default function Navbar() {
  return (
    <div className="print:hidden">
      <NewProductAlert />
      <TrustBar />

      <header className="sticky top-0 z-50 border-b border-[#C9A227]/30 bg-white shadow-sm relative">

        <div className="mx-auto grid h-28 max-w-7xl grid-cols-[auto_1fr_auto] items-center gap-4 pl-1 pr-4 lg:pl-2 lg:pr-6">

          {/* Logo */}

          <Link
            href="/"
            className="flex shrink-0 items-center justify-self-start transition duration-300 hover:scale-105"
          >
            <Image
              src="/images/logo/logo-horizontal.png"
              alt="Aarvya Naturals"
              width={380}
              height={100}
              priority
              className="h-24 w-auto object-contain"
            />
          </Link>

          {/* Navigation — always visually centered in the header,
              regardless of how wide the logo or the actions cluster
              on either side end up being */}

          <div className="justify-self-center">
            <NavLinks />
          </div>

          {/* User Menu (account + cart only — WhatsApp is now a
              floating button, Suggestions lives in the account menu,
              and social links live in the footer, so this cluster
              stays compact and never overflows) */}

          <div className="justify-self-end">
            <UserMenu />
          </div>

        </div>

      </header>
    </div>
  );
}
