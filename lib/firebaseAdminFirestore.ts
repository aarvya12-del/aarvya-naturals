// A second, narrower Firebase Admin entry point — Firestore access
// only, deliberately NOT importing firebase-admin/auth.
//
// Why this exists as a separate file from lib/firebaseAdmin.ts:
// firebase-admin/auth pulls in google-auth-library -> jwks-rsa -> jose,
// and jose ships as a pure ES Module that Node's require() genuinely
// cannot load (not a bundler config problem — Node itself can't do
// this). Any route that imports firebase-admin/auth, even if it never
// calls an auth method, crashes with ERR_REQUIRE_ESM the moment the
// module loads.
//
// The reminder-emails cron route only ever needed Firestore, not
// Auth — so instead of dragging that broken import chain in, this
// file initializes a second Admin App instance using only
// firebase-admin/app + firebase-admin/firestore, which never touches
// jwks-rsa/jose at all.

import { getApps, initializeApp, cert, App } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const APP_NAME = "firestore-only";

function getFirestoreOnlyApp(): App {
  const existing = getApps().find((a) => a.name === APP_NAME);
  if (existing) return existing;

  return initializeApp(
    {
      credential: cert({
        projectId: process.env.FIREBASE_ADMIN_PROJECT_ID,
        clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    },
    APP_NAME
  );
}

export const adminDbOnly = getFirestore(getFirestoreOnlyApp());
