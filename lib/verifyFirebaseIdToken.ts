import { createVerify, createPublicKey } from "crypto";

// Verifies a Firebase Auth ID token WITHOUT using firebase-admin/auth.
//
// Why this exists: firebase-admin/auth pulls in google-auth-library ->
// jwks-rsa -> jose, and jose ships as a pure ES Module that Node's
// require() genuinely cannot load on Vercel (not a config problem —
// a real Node limitation). This bit us twice already (the reminder
// cron, then this refund route). Rather than add yet another
// third-party JWT library that might turn out to have the same
// problem, this does the verification by hand using only Node's
// built-in `crypto` — the same thing firebase-admin does internally,
// just without the broken dependency chain.
//
// Google's own docs describe exactly this manual-verification
// approach as the supported alternative to the Admin SDK:
// https://firebase.google.com/docs/auth/admin/verify-id-tokens#verify_id_tokens_using_a_third-party_jwt_library

const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

type CertCache = { certs: Record<string, string>; expiresAt: number } | null;
let certCache: CertCache = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (certCache && certCache.expiresAt > Date.now()) {
    return certCache.certs;
  }

  const res = await fetch(CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Google public certs: ${res.status}`);
  }

  const certs = (await res.json()) as Record<string, string>;

  // Google's response says how long these are valid for via
  // Cache-Control — fall back to 1 hour if that header is missing.
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSeconds = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;

  certCache = { certs, expiresAt: Date.now() + maxAgeSeconds * 1000 };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  return Buffer.from(input.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

export type VerifiedFirebaseToken = {
  uid: string;
  email?: string;
  email_verified?: boolean;
  [claim: string]: unknown;
};

export async function verifyFirebaseIdToken(
  idToken: string
): Promise<VerifiedFirebaseToken> {
  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  if (!projectId) {
    throw new Error("FIREBASE_ADMIN_PROJECT_ID is not configured");
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed token");
  }

  const [headerB64, payloadB64, signatureB64] = parts;

  const header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
  const payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));

  if (header.alg !== "RS256") {
    throw new Error(`Unexpected token algorithm: ${header.alg}`);
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error("No matching public key for this token");
  }

  const publicKey = createPublicKey(cert);
  const signingInput = `${headerB64}.${payloadB64}`;
  const signature = base64UrlDecode(signatureB64);

  const verifier = createVerify("RSA-SHA256");
  verifier.update(signingInput);
  const isValid = verifier.verify(publicKey, signature);

  if (!isValid) {
    throw new Error("Invalid token signature");
  }

  const now = Math.floor(Date.now() / 1000);

  if (payload.exp == null || now >= payload.exp) {
    throw new Error("Token expired");
  }
  if (payload.iat == null || now < payload.iat - 300) {
    // small clock-skew allowance, matching firebase-admin's own tolerance
    throw new Error("Token used before issued");
  }
  if (payload.aud !== projectId) {
    throw new Error("Token audience mismatch");
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error("Token issuer mismatch");
  }
  if (!payload.sub || typeof payload.sub !== "string") {
    throw new Error("Token missing subject");
  }

  return { ...payload, uid: payload.sub };
}
