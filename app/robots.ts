import type { MetadataRoute } from "next";

const SITE_URL = "https://www.aarvyanaturals.in";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/admin/",
        "/cart",
        "/checkout",
        "/payment",
        "/order-success",
        "/orders",
        "/addresses",
        "/profile",
        "/wishlist",
        "/login",
        "/register",
        "/forgot-password",
        "/suggestions",
        "/review",
        "/api/",
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
