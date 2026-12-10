"use client";

import Link from "next/link";
import { loginUrl, registerUrl } from "@/lib/authRedirect";

type Props = {
  // Where to bring the customer back to once they are signed in.
  next: string;
};

// Shown instead of the checkout / review / payment content when a
// guest reaches those steps. An account is required to place an order
// so that the order is saved against it, can be tracked, and the
// confirmation email and invoice are tied to it.
export default function CheckoutAuthGate({ next }: Props) {
  return (
    <main className="min-h-screen bg-[#FDFBF7] px-6 py-16">
      <div className="mx-auto max-w-lg rounded-3xl bg-white p-8 text-center shadow-xl sm:p-10">
        <h1 className="text-3xl font-bold text-[#0B3C8C]">
          Create an account to place your order
        </h1>

        <p className="mt-4 text-gray-600">
          Log in or create a free account to continue. Your cart is saved —
          you will come straight back here.
        </p>

        <div className="mt-6 space-y-2 rounded-2xl bg-[#F8FAFC] p-5 text-left text-sm text-gray-700">
          <p>✅ Track your order from packing to delivery</p>
          <p>✅ Order confirmation and invoice by email</p>
          <p>✅ View your complete order history</p>
          <p>✅ Save delivery addresses for faster checkout</p>
        </div>

        <Link
          href={registerUrl(next)}
          className="mt-8 block w-full rounded-full bg-[#0B3C8C] py-4 text-center font-semibold text-white hover:bg-blue-800"
        >
          Create Free Account
        </Link>

        <Link
          href={loginUrl(next)}
          className="mt-4 block w-full rounded-full border-2 border-[#0B3C8C] py-4 text-center font-semibold text-[#0B3C8C] hover:bg-[#0B3C8C] hover:text-white"
        >
          I already have an account — Log in
        </Link>
      </div>
    </main>
  );
}
