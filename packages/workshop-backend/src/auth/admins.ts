// Deployment admins come from the ADMINS env var (not AdminConfig), so a compromised admin session
// cannot widen who has /admin. Tolerates both a real array binding and a JSON-array string, because
// `.env` / Compose pass strings.

/**
 * Deployment admin account ids from the ADMINS env var.
 * Accepts a string[] binding or a JSON-array string. Empty / unset → [].
 */
export function listDeploymentAdmins(env: Cloudflare.Env): string[] {
  let admins: unknown = env.ADMINS;
  if (!admins) return [];

  if (typeof admins === "string") {
    // Admins should be a JSON binding of array type, but `.env` doesn't actually let you
    // specify JSON bindings, so we also support a string that parses as JSON array.
    admins = JSON.parse(admins);
  }

  if (!Array.isArray(admins)) {
    throw new TypeError("ADMINS must be configured as an array of usernames.");
  }

  return admins.filter((a): a is string => typeof a === "string");
}

/** Whether an account id (email or legacy username) is a deployment admin. */
export function isDeploymentAdmin(env: Cloudflare.Env, accountId: string): boolean {
  if (!accountId) return false;
  return listDeploymentAdmins(env).includes(accountId);
}
