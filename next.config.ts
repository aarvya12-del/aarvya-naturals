import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,

  images: {
    // AVIF conversion was breaking right-click "Open image in new
    // tab" and producing downloaded files that many OS photo viewers
    // can't open. Serving webp (or the original file) instead of
    // avif fixes both.
    formats: ["image/webp"],

    // Product photos uploaded from the admin panel are stored in
    // Firebase Storage, so Next's image optimizer must be allowed to
    // fetch from there.
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/v0/b/**",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
        pathname: "/**",
      },
    ],
  },

  experimental: {
    optimizePackageImports: [],
  },

  // firebase-admin (via google-auth-library -> jwks-rsa -> jose) ships
  // an ES Module deep in its dependency chain that Vercel's bundler
  // can't require() correctly. Marking just "firebase-admin" external
  // was enough to fix /api/refund-order, but /api/cron/reminder-emails
  // calls adminAuth.getUser(), which pulls in a different part of that
  // same chain and hit the identical crash — so the fix needs to cover
  // the whole chain, not just the top-level package.
  serverExternalPackages: [
    "firebase-admin",
    "google-auth-library",
    "gaxios",
    "gcp-metadata",
    "jwks-rsa",
    "jose",
  ],
};

export default nextConfig;