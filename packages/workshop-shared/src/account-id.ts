/**
 * Normalize a sign-in identifier to its canonical form: trimmed and lowercased.
 *
 * Password hashing salts the Argon2id input with this string, so the client and server must agree
 * on the exact form before hashing. Without this, typing `Admin` vs `admin` (or any mixed-case
 * email) produces different hashes and login fails.
 */
export function normalizeAccountId(raw: string): string {
  return raw.trim().toLowerCase();
}

/**
 * Whether an identifier looks like an email address (as opposed to a legacy username).
 *
 * Used only for UI/validation branching; the server still applies its own stricter checks.
 */
export function isEmailAccountId(id: string): boolean {
  return id.includes("@");
}
