import type { Metadata } from "next";
import type { ReactNode } from "react";
import AdminLayoutClient from "./AdminLayoutClient";

// Overrides the public storefront manifest (which would otherwise
// prompt customers to "Install Aarvya Naturals") with the
// admin-specific one, so only /admin ever offers "Install Aarvya
// Admin".
export const metadata: Metadata = {
  title: "Aarvya Admin",
  manifest: "/admin/manifest.webmanifest",
};

export default function AdminLayout({ children }: { children: ReactNode }) {
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
