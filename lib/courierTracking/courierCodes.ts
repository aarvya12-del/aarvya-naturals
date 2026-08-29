// ⚠️ FILL IN THE REAL CODES ONCE YOU HAVE A PROVIDER ACCOUNT.
// Aggregators identify each courier by their own internal code, not
// by name — e.g. Shipway might call ST Courier "stcourier" and
// India Post "indiapost" in its carrier list, but the exact string
// is only visible from your account's carrier list / API docs.
// These placeholders exist so the rest of the app has one place to
// look this up — update the values here when you sign up, nothing
// else needs to change.

export const COURIER_CODES: Record<string, string> = {
  "ST Courier": "TODO_ST_COURIER_CODE",
  "India Post": "TODO_INDIA_POST_CODE",
};

export const AARVYA_COURIERS = ["ST Courier", "India Post", "Other"] as const;
