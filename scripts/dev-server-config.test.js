import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  getWranglerPortFromBackendHost,
  getFlagValue,
  hasFlag,
  parseAdmins,
  gatekeeperShortName,
  stripTrailingSlashes,
  gatekeeperBaseUrl,
  sharingDomainFromPublicBaseUrl,
  buildWranglerDevArgs,
} from "./dev-server-config.js";

describe("getWranglerPortFromBackendHost", () => {
  it("extracts a port from a localhost backend host", () => {
    assert.equal(getWranglerPortFromBackendHost("localhost:9000"), "9000");
  });

  it("extracts a port from an IPv6 backend host", () => {
    assert.equal(getWranglerPortFromBackendHost("[::1]:9001"), "9001");
  });

  it("returns null when the backend host has no port", () => {
    assert.equal(getWranglerPortFromBackendHost("localhost"), null);
  });

  it("rejects invalid ports", () => {
    assert.throws(
        () => getWranglerPortFromBackendHost("localhost:99999"),
        /VITE_BACKEND_HOST must include a valid port/);
  });

  it("rejects invalid IPv6 ports", () => {
    assert.throws(
        () => getWranglerPortFromBackendHost("[::1]:99999"),
        /VITE_BACKEND_HOST must include a valid port/);
  });

  it("rejects port zero", () => {
    assert.throws(
        () => getWranglerPortFromBackendHost("localhost:0"),
        /VITE_BACKEND_HOST must include a valid port/);
  });

  it("rejects invalid hosts", () => {
    assert.throws(
        () => getWranglerPortFromBackendHost("http://localhost:9000"),
        /VITE_BACKEND_HOST must include a valid host/);
  });
});

describe("getFlagValue / hasFlag", () => {
  it("reads a value after a flag", () => {
    assert.equal(getFlagValue(["--ip", "0.0.0.0", "--no-watch"], "--ip"), "0.0.0.0");
  });

  it("returns null when the flag is absent", () => {
    assert.equal(getFlagValue(["--no-watch"], "--ip"), null);
  });

  it("rejects a flag without a value", () => {
    assert.throws(() => getFlagValue(["--ip"], "--ip"), /--ip requires a value/);
  });

  it("rejects a flag whose next token is another flag", () => {
    assert.throws(
        () => getFlagValue(["--ip", "--persist-to", "/data"], "--ip"),
        /--ip requires a value/);
  });

  it("detects boolean flags", () => {
    assert.equal(hasFlag(["--no-watch"], "--no-watch"), true);
    assert.equal(hasFlag(["--serve-frontend-assets"], "--no-watch"), false);
  });
});

describe("parseAdmins", () => {
  it("defaults to admin when unset or empty", () => {
    assert.deepEqual(parseAdmins(undefined), ["admin"]);
    assert.deepEqual(parseAdmins(""), ["admin"]);
    assert.deepEqual(parseAdmins("   "), ["admin"]);
  });

  it("parses a comma-separated list", () => {
    assert.deepEqual(parseAdmins("admin,alice"), ["admin", "alice"]);
    assert.deepEqual(parseAdmins(" bob , carol "), ["bob", "carol"]);
  });

  it("parses a JSON array string", () => {
    assert.deepEqual(parseAdmins('["admin","dave"]'), ["admin", "dave"]);
  });

  it("rejects a non-array JSON value", () => {
    assert.throws(() => parseAdmins('"admin"'), /ADMINS JSON value must be an array/);
  });
});

describe("gatekeeper URL helpers", () => {
  it("strips trailing slashes", () => {
    assert.equal(stripTrailingSlashes("https://os.example.com/"), "https://os.example.com");
    assert.equal(stripTrailingSlashes("https://os.example.com///"), "https://os.example.com");
  });

  it("derives short names from package names", () => {
    assert.equal(gatekeeperShortName("gatekeeper-github"), "github");
    assert.equal(gatekeeperShortName("gatekeeper-mcp-portal"), "mcp-portal");
  });

  it("builds gatekeeper BASE_URL from PUBLIC_BASE_URL", () => {
    assert.equal(
        gatekeeperBaseUrl("https://os.example.com/", "github"),
        "https://os.example.com/gatekeeper/github");
  });

  it("uses PUBLIC_BASE_URL as the context sharingDomain when set", () => {
    assert.equal(
        sharingDomainFromPublicBaseUrl("https://os.example.com/"),
        "https://os.example.com");
    assert.equal(sharingDomainFromPublicBaseUrl(undefined), "dev");
    assert.equal(sharingDomainFromPublicBaseUrl(""), "dev");
  });
});

describe("buildWranglerDevArgs", () => {
  it("flattens config paths and optional flags", () => {
    assert.deepEqual(
        buildWranglerDevArgs({
          configs: ["wrangler.dev.jsonc", "packages/workshop-backend/wrangler.dev.jsonc"],
          port: "8787",
          ip: "0.0.0.0",
          persistTo: "/data/state",
          showInteractive: false,
        }),
        [
          "-c", "wrangler.dev.jsonc",
          "-c", "packages/workshop-backend/wrangler.dev.jsonc",
          "--port", "8787",
          "--ip", "0.0.0.0",
          "--persist-to", "/data/state",
          "--show-interactive-dev-session", "false",
        ]);
  });

  it("omits optional flags when unset / interactive", () => {
    assert.deepEqual(
        buildWranglerDevArgs({ configs: ["wrangler.dev.jsonc"] }),
        ["-c", "wrangler.dev.jsonc"]);
  });

  it("requires at least one config", () => {
    assert.throws(() => buildWranglerDevArgs({ configs: [] }), /at least one config/);
  });
});
