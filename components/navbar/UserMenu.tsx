"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import NotificationBell from "@/components/navbar/NotificationBell";

import {
  ShoppingCart,
  ChevronDown,
  LogOut,
  Heart,
  Package,
  MapPin,
  MessageSquarePlus,
  UserCircle,
} from "@/components/Icons";

export default function UserMenu() {
  const { cart } = useCart();
  const { user, loading, logout } = useAuth();

  const [open, setOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);

  const totalItems = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const initials =
    user?.displayName
      ?.split(" ")
      .map((word) => word[0])
      .join("")
      .toUpperCase() ||
    user?.email?.charAt(0).toUpperCase() ||
    "A";

  const closeMenu = () => setOpen(false);

  return (
    <div className="flex items-center gap-3 sm:gap-5">

      {/* Updates bell — logged-in customers only (renders nothing otherwise) */}
      <NotificationBell />

      {/* Cart — sits to the left of Account/Login */}

      <Link
        href="/cart"
        aria-label="Cart"
        className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#0B3C8C]/70 text-[#0B3C8C] transition hover:border-[#0B3C8C] hover:bg-blue-50"
      >
        <ShoppingCart size={22} />

        {totalItems > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#C9A227] text-[11px] font-bold text-white">
            {totalItems}
          </span>
        )}
      </Link>

      {/* Divider */}
      <div className="hidden h-8 w-px bg-gray-200 sm:block" />

      {/* Account */}

      {!loading &&
        (user ? (
          <div ref={menuRef} className="relative">
            <button
              onClick={() => setOpen((prev) => !prev)}
              className="flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-blue-50"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0B3C8C] font-bold text-white">
                {initials}
              </div>

              <span className="hidden font-semibold text-[#0B3C8C] sm:inline">
                {user.displayName || user.email?.split("@")[0]}
              </span>

              <ChevronDown
                size={18}
                className={`text-[#0B3C8C] transition-transform duration-300 ${
                  open ? "rotate-180" : ""
                }`}
              />
            </button>

            <div
              className={`absolute right-0 mt-3 w-64 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-2xl transition-all duration-200 ${
                open
                  ? "visible translate-y-0 opacity-100"
                  : "invisible -translate-y-2 opacity-0"
              }`}
            >
              <Link
                href="/profile"
                onClick={closeMenu}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-blue-50"
              >
                <UserCircle size={20} />
                My Profile
              </Link>

              <Link
                href="/orders"
                onClick={closeMenu}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-blue-50"
              >
                <Package size={20} />
                My Orders
              </Link>

              <Link
                href="/wishlist"
                onClick={closeMenu}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-blue-50"
              >
                <Heart size={20} />
                Wishlist
              </Link>

              <Link
                href="/addresses"
                onClick={closeMenu}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-blue-50"
              >
                <MapPin size={20} />
                Addresses
              </Link>

              <Link
                href="/suggestions"
                onClick={closeMenu}
                className="flex items-center gap-3 px-5 py-4 transition hover:bg-blue-50"
              >
                <MessageSquarePlus size={20} />
                Suggestions &amp; Feedback
              </Link>

              <button
                onClick={async () => {
                  closeMenu();
                  await logout();
                }}
                className="flex w-full items-center gap-3 px-5 py-4 text-red-600 transition hover:bg-red-50"
              >
                <LogOut size={20} />
                Logout
              </button>
            </div>
          </div>
        ) : (
          <Link
            href="/login"
            className="rounded-full border border-[#0B3C8C]/70 px-5 py-2.5 font-semibold text-[#0B3C8C] transition hover:border-[#0B3C8C] hover:bg-blue-50"
          >
            Login
          </Link>
        ))}

    </div>
  );
}
