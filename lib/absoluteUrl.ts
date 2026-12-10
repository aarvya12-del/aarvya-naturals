const SITE_URL = "https://www.aarvyanaturals.in";

/**
 * Product images can now be either a local path ("/images/products/x.png")
 * or a full URL (Firebase Storage). Only prefix the site address when
 * it's a local path — otherwise structured data ends up with
 * "https://www.aarvyanaturals.inhttps://firebasestorage..." which is broken.
 */
export function absoluteUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}
