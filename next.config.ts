import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,

  images: {
    formats: ["image/avif", "image/webp"],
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