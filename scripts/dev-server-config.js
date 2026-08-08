export function getWranglerPortFromBackendHost(backendHost) {
  const trimmed = backendHost.trim();
  if (!trimmed) return null;
  if (trimmed.includes("://")) {
    throw new Error("VITE_BACKEND_HOST must include a valid host with an optional port.");
  }

  let url;
  try {
    url = new URL(`http://${trimmed}`);
  } catch {
    if (/(^.*\]:|^[^:]+:)[^:]+$/.test(trimmed)) {
      throw new Error("VITE_BACKEND_HOST must include a valid port between 1 and 65535.");
    }
    throw new Error("VITE_BACKEND_HOST must include a valid host with an optional port.");
  }

  if (!url.port) return null;

  const port = Number(url.port);
  if (port < 1) {
    throw new Error("VITE_BACKEND_HOST must include a valid port between 1 and 65535.");
  }

  return url.port;
}

/** Return the value after `--flag` in argv, or null when the flag is absent. */
export function getFlagValue(argv, flagName) {
  const flag = flagName.startsWith("--") ? flagName : `--${flagName}`;
  const idx = argv.indexOf(flag);
  if (idx === -1) return null;
  const value = argv[idx + 1];
  if (value === undefined || value.startsWith("--")) {
    throw new Error(`${flag} requires a value.`);
  }
  return value;
}

/** Whether `argv` contains the given boolean flag (e.g. `--no-watch`). */
export function hasFlag(argv, flagName) {
  const flag = flagName.startsWith("--") ? flagName : `--${flagName}`;
  return argv.includes(flag);
}

/**
 * Parse ADMINS from an env string into a username array.
 * Accepts comma-separated names (`admin,alice`) or a JSON array string (`["admin"]`).
 * Empty / unset falls back to `["admin"]` (the local-dev default).
 */
export function parseAdmins(raw) {
  if (raw === undefined || raw === null) return ["admin"];
  const trimmed = String(raw).trim();
  if (!trimmed) return ["admin"];
  // JSON forms (`["admin"]` or a mistaken `"admin"`) must resolve to a string array.
  if (trimmed.startsWith("[") || trimmed.startsWith('"')) {
    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      throw new Error(`ADMINS JSON value is invalid: ${err.message}`, { cause: err });
    }
    if (!Array.isArray(parsed) || !parsed.every(v => typeof v === "string")) {
      throw new Error("ADMINS JSON value must be an array of strings.");
    }
    const names = parsed.map(s => s.trim()).filter(Boolean);
    return names.length > 0 ? names : ["admin"];
  }
  const names = trimmed.split(",").map(s => s.trim()).filter(Boolean);
  return names.length > 0 ? names : ["admin"];
}

/** `gatekeeper-github` -> `github`; `gatekeeper-mcp-portal` -> `mcp-portal`. */
export function gatekeeperShortName(pkgName) {
  if (!pkgName.startsWith("gatekeeper-")) {
    throw new Error(`not a gatekeeper package name: ${pkgName}`);
  }
  return pkgName.slice("gatekeeper-".length);
}

/** Strip trailing slashes from a public origin URL. */
export function stripTrailingSlashes(url) {
  return String(url).replace(/\/+$/, "");
}

/**
 * Derive a gatekeeper's OAuth BASE_URL from the deployment's public origin.
 * Mirrors the production manifest contract: `$PUBLIC_BASE_URL/gatekeeper/<short>`.
 */
export function gatekeeperBaseUrl(publicBaseUrl, shortName) {
  return `${stripTrailingSlashes(publicBaseUrl)}/gatekeeper/${shortName}`;
}

/**
 * Context Library sharingDomain: use the public origin when set (same as production
 * `$PUBLIC_BASE_URL`), otherwise the local-dev sentinel `"dev"`.
 */
export function sharingDomainFromPublicBaseUrl(publicBaseUrl) {
  if (publicBaseUrl === undefined || publicBaseUrl === null) return "dev";
  const trimmed = String(publicBaseUrl).trim();
  return trimmed ? stripTrailingSlashes(trimmed) : "dev";
}

/**
 * Assemble the argument list for `wrangler dev` from resolved options.
 * Pure helper so unit tests can cover flag wiring without spawning wrangler.
 */
export function buildWranglerDevArgs({
  configs,
  port = null,
  ip = null,
  persistTo = null,
  showInteractive = true,
} = {}) {
  if (!Array.isArray(configs) || configs.length === 0) {
    throw new Error("buildWranglerDevArgs requires at least one config path.");
  }
  const args = configs.flatMap(c => ["-c", c]);
  if (port != null && port !== "") args.push("--port", String(port));
  if (ip != null && ip !== "") args.push("--ip", String(ip));
  if (persistTo != null && persistTo !== "") args.push("--persist-to", String(persistTo));
  if (!showInteractive) args.push("--show-interactive-dev-session", "false");
  return args;
}
