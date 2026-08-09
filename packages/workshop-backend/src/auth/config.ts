// Configuration for sign-in via authentication gatekeepers (an optional, additive login feature)
// and optional signup restrictions (SIGNUP_EMAIL_DOMAINS).
//
// Authentication is provided by gatekeepers (e.g. "google", "github", "cloudflare") that advertise
// `providesAuth`. A deployment opts specific gatekeepers into the login UI via the AUTH_GATEKEEPERS
// allowlist (comma-separated vendor ids). When set, each listed, auth-capable gatekeeper gets a
// "Continue with ..." button alongside the normal username/password form (unless password auth is
// disabled). All OFF by default.

// Parse the AUTH_GATEKEEPERS allowlist into a list of gatekeeper vendor ids (lowercased). These are
// the gatekeepers permitted to drive sign-in; a vendor must also actually advertise `providesAuth`
// to be offered. Empty when unset.
export function getAuthGatekeeperAllowlist(env: Cloudflare.Env): string[] {
  const raw = (env as { AUTH_GATEKEEPERS?: string }).AUTH_GATEKEEPERS;
  if (!raw) return [];
  return raw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

// Whether the deployment has opted any gatekeeper into sign-in.
export function hasAuthGatekeepers(env: Cloudflare.Env): boolean {
  return getAuthGatekeeperAllowlist(env).length > 0;
}

// Whether username/password login + signup is available. Enabled by default. An installation can
// set DISABLE_PASSWORD_AUTH=true to be OAuth-only — but that only takes effect when at least one
// auth gatekeeper is allowlisted, otherwise we'd lock everyone out, so password auth stays on.
export function isPasswordAuthEnabled(env: Cloudflare.Env): boolean {
  if (env.DISABLE_PASSWORD_AUTH !== "true") return true;
  return !hasAuthGatekeepers(env);
}

/**
 * Parse SIGNUP_EMAIL_DOMAINS into a list of lowercased domain names (no leading `@`).
 *
 * Accepts `hseri.com,hseri.cn` or `@hseri.com, @hseri.cn`. Empty / unset means no domain
 * restriction — new accounts may use any verified email (or the legacy username path when SMTP
 * is also unset).
 */
export function getSignupEmailDomains(env: Cloudflare.Env): string[] {
  const raw = env.SIGNUP_EMAIL_DOMAINS;
  if (!raw) return [];
  return raw.split(",")
      .map(s => s.trim().toLowerCase().replace(/^@/, ""))
      .filter(Boolean);
}

/**
 * Whether a verified email may open a new account under the deployment's domain allowlist.
 *
 * Exact match on the domain after `@` (lowercased); subdomains do not match
 * (`user@mail.hseri.com` is not allowed when the list is just `hseri.com`). When the allowlist
 * is empty, always returns true.
 */
export function isSignupEmailAllowed(env: Cloudflare.Env, email: string): boolean {
  const domains = getSignupEmailDomains(env);
  if (domains.length === 0) return true;
  const at = email.lastIndexOf("@");
  if (at < 0) return false;
  const domain = email.slice(at + 1).toLowerCase();
  return domains.includes(domain);
}
