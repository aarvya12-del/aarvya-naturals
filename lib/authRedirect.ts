// Helpers for sending a guest through login / sign-up and back again.
//
// `next` is user-controllable (it travels in the URL), so it is only
// ever honoured when it is a plain on-site path — never an absolute
// or protocol-relative URL — to avoid open-redirect abuse.

export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/")) return null;
  if (raw.startsWith("//") || raw.startsWith("/\\")) return null;
  return raw;
}

export function loginUrl(next: string): string {
  return `/login?next=${encodeURIComponent(next)}`;
}

export function registerUrl(next: string): string {
  return `/register?next=${encodeURIComponent(next)}`;
}
