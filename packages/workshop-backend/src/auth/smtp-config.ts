// Reads optional SMTP submission settings from env. When unset, email-code signup is unavailable
// and the deployment keeps the legacy username/password createAccount path.

import type { SmtpConfig } from "@gadgets/backend-utils/smtp";

/**
 * Parse SMTP_* / EMAIL_FROM into an SmtpConfig, or null when the deployment has not configured
 * outbound mail (email-code signup stays off).
 */
export function getSmtpConfig(env: Cloudflare.Env): SmtpConfig | null {
  const host = env.SMTP_HOST?.trim();
  const user = env.SMTP_USER?.trim();
  const pass = env.SMTP_PASS;
  const from = env.EMAIL_FROM?.trim();
  if (!host || !user || !pass || !from) return null;

  const portRaw = env.SMTP_PORT?.trim();
  const port = portRaw ? Number(portRaw) : 465;
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port number.");
  }

  // Default secure=true for 465 (implicit TLS); for other ports require an explicit SMTP_SECURE.
  const secureEnv = env.SMTP_SECURE?.trim().toLowerCase();
  const secure = secureEnv === undefined || secureEnv === ""
    ? port === 465
    : secureEnv === "true" || secureEnv === "1";

  return { host, port, secure, user, pass, from };
}

/** Whether email-code signup can run (SMTP is fully configured). */
export function isEmailSignupConfigured(env: Cloudflare.Env): boolean {
  try {
    return getSmtpConfig(env) !== null;
  } catch {
    return false;
  }
}
