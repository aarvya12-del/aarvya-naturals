import { auth } from "@/lib/firebase";

/**
 * Shrinks a photo in the browser BEFORE uploading, so a 6 MB phone
 * photo becomes a ~150-400 KB file. Photos are opaque, so we flatten
 * onto white and save as JPEG (opens everywhere, unlike AVIF/WebP when
 * downloaded). If the result is still bigger than `limitBytes`, it is
 * shrunk further until it fits.
 */
async function compressImage(
  file: File,
  maxSide: number,
  limitBytes = 700 * 1024,
  square = false
): Promise<Blob> {
  const bitmap = await createImageBitmap(file);

  let side = maxSide;
  let quality = 0.85;

  for (let attempt = 0; attempt < 8; attempt++) {
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    // Product photos are centred on a white square, so a wide or tall
    // photo is never cropped on the product cards and pages.
    const canvasW = square ? Math.max(width, height) : width;
    const canvasH = square ? Math.max(width, height) : height;

    const canvas = document.createElement("canvas");
    canvas.width = canvasW;
    canvas.height = canvasH;

    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser couldn't process this image.");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.drawImage(
      bitmap,
      Math.round((canvasW - width) / 2),
      Math.round((canvasH - height) / 2),
      width,
      height
    );

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", quality)
    );
    if (!blob) throw new Error("Couldn't compress this image — try a JPG or PNG.");

    if (blob.size <= limitBytes) {
      bitmap.close?.();
      return blob;
    }

    // Too big — lower quality first, then the pixel size.
    if (quality > 0.65) quality -= 0.1;
    else side = Math.round(side * 0.8);
  }

  bitmap.close?.();
  throw new Error("That image is too large even after shrinking. Try a smaller photo.");
}

async function uploadImage(
  file: File,
  folder: "products" | "banners" | "categories",
  nameHint: string,
  maxSide: number,
  square = false
): Promise<string> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error("Please log in as the admin and try again.");

  const blob = await compressImage(file, maxSide, 700 * 1024, square);

  const form = new FormData();
  form.append("file", new File([blob], "image.jpg", { type: "image/jpeg" }));
  form.append("folder", folder);
  form.append("name", nameHint);

  const res = await fetch("/api/admin/upload-image", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  let data: { success?: boolean; url?: string; message?: string } = {};
  try {
    data = await res.json();
  } catch {
    // fall through to the generic error below
  }

  if (!res.ok || !data.success || !data.url) {
    throw new Error(data.message || "Upload failed. Please try again.");
  }

  return data.url;
}

/**
 * Uploads a product photo and returns the address it is served from
 * (e.g. /site-images/almonds-ab12cd), ready to store in the product's
 * `image` field. Admin-only (checked on the server).
 */
export function uploadProductImage(file: File, slugHint: string) {
  return uploadImage(file, "products", slugHint, 1600, true);
}

/** Same, for wide offer banners. */
export function uploadBannerImage(file: File, nameHint: string) {
  return uploadImage(file, "banners", nameHint, 2000);
}

/** Same, for the homepage card image of a category. */
export function uploadCategoryImage(file: File, nameHint: string) {
  return uploadImage(file, "categories", nameHint, 1200);
}
