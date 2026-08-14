// Basic format check — good enough to catch empty/obviously-malformed
// addresses before checkout, not full RFC 5322 validation.
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
