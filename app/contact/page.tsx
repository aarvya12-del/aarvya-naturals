import type { Metadata } from "next";
import Breadcrumb from "@/components/Breadcrumb";
import { Mail, Phone, MapPin, MessageCircle } from "@/components/Icons";

export const metadata: Metadata = {
  title: "Contact Us | Aarvya Naturals — Coimbatore",

  description:
    "Get in touch with Aarvya Naturals in Saravanampatti, Coimbatore for orders, bulk enquiries or support. Call, WhatsApp or email us directly.",

  alternates: {
    canonical: "/contact",
  },
};

export default function ContactPage() {
  return (
    <main className="min-h-screen bg-gray-50 pb-20">
      <div className="mx-auto max-w-7xl px-6 pt-8">
        <Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Contact" }]} />

        {/* Title */}
        <div className="mt-5">
          <h1 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">
            Contact Us
          </h1>

          <p className="mt-3 text-gray-500">We&apos;d love to hear from you.</p>
        </div>

        {/* Contact Section */}
        <div className="mt-10 grid gap-8 md:grid-cols-2">

          {/* Contact Details */}
          <div className="rounded-2xl border border-gray-200 bg-white p-8 shadow-sm sm:p-10">
            <h2 className="text-2xl font-bold text-[#0B3C8C]">
              Contact Information
            </h2>

            <div className="mt-7 space-y-6">
              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50">
                  <Mail size={20} className="text-[#0B3C8C]" />
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900">Email</h3>
                  <p className="text-gray-600">aarvya12@gmail.com</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50">
                  <Phone size={20} className="text-[#0B3C8C]" />
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900">Phone / WhatsApp</h3>
                  <p className="text-gray-600">+91 63746 26691</p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50">
                  <MapPin size={20} className="text-[#0B3C8C]" />
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900">Address</h3>
                  <p className="text-gray-600">
                    Ammankovil,
                    <br />
                    Saravanampatti,
                    <br />
                    Coimbatore - 641035
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue-50">
                  <MessageCircle size={20} className="text-[#0B3C8C]" />
                </span>
                <div>
                  <h3 className="font-semibold text-gray-900">Working Hours</h3>
                  <p className="text-gray-600">10:00 AM - 9:00 PM</p>
                </div>
              </div>
            </div>
          </div>

          {/* WhatsApp Card */}
          <div className="flex flex-col rounded-2xl border border-gray-200 bg-[#0B3C8C] p-8 text-white shadow-sm sm:p-10">
            <h2 className="text-2xl font-bold">Order via WhatsApp</h2>

            <p className="mt-5 flex-1 leading-8 text-blue-100">
              Looking for premium dry fruits, healthy seeds or carefully
              curated healthy products? Send us a message and we&apos;ll help
              you choose the perfect products for your needs.
            </p>

            <a
              href="https://wa.me/916374626691?text=Hello%20Aarvya%20Naturals,%20I'm%20interested%20in%20your%20products."
              target="_blank"
              rel="noopener noreferrer"
              className="mt-8 inline-flex items-center justify-center gap-2 rounded-full bg-green-600 px-8 py-3.5 font-semibold transition hover:bg-green-700"
            >
              <MessageCircle size={18} />
              Chat on WhatsApp
            </a>
          </div>

        </div>
      </div>
    </main>
  );
}
