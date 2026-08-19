import { NextResponse } from "next/server";

// Next.js's special manifest.ts file convention only works at the app
// root, so a second, admin-specific manifest (referenced by
// app/admin/layout.tsx) has to be served as a plain route handler
// instead — this is that file.
export async function GET() {
  return NextResponse.json(
    {
      id: "/admin",
      name: "Aarvya Admin",
      short_name: "Aarvya Admin",
      description:
        "Aarvya Naturals Admin Panel for managing products, inventory, customers and orders.",

      start_url: "/admin",
      scope: "/admin",
      display: "standalone",
      orientation: "portrait",

      background_color: "#ffffff",
      theme_color: "#0f172a",

      icons: [
        {
          src: "/icons/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          src: "/icons/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        },
        {
          src: "/icons/maskable-icon.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    {
      headers: {
        "Content-Type": "application/manifest+json",
      },
    }
  );
}
