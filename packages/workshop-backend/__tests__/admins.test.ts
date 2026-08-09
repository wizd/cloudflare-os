import { describe, expect, it } from "vitest";
import { isDeploymentAdmin, listDeploymentAdmins } from "../src/auth/admins.js";
import {
  mergeUserRegistryRecord,
  type UserRegistryRecord,
} from "../src/auth/user-registry.js";

function env(partial: { ADMINS?: string | string[] }): Cloudflare.Env {
  return partial as unknown as Cloudflare.Env;
}

describe("listDeploymentAdmins / isDeploymentAdmin", () => {
  it("returns empty when unset", () => {
    expect(listDeploymentAdmins(env({}))).toEqual([]);
    expect(isDeploymentAdmin(env({}), "admin")).toBe(false);
  });

  it("accepts a string[] binding", () => {
    expect(listDeploymentAdmins(env({ ADMINS: ["you@hseri.com", "other@hseri.cn"] }))).toEqual([
      "you@hseri.com",
      "other@hseri.cn",
    ]);
    expect(isDeploymentAdmin(env({ ADMINS: ["you@hseri.com"] }), "you@hseri.com")).toBe(true);
    expect(isDeploymentAdmin(env({ ADMINS: ["you@hseri.com"] }), "nope@hseri.com")).toBe(false);
  });

  it("accepts a JSON-array string", () => {
    expect(listDeploymentAdmins(env({ ADMINS: '["admin","dave"]' }))).toEqual(["admin", "dave"]);
  });

  it("throws when ADMINS is not an array", () => {
    expect(() => listDeploymentAdmins(env({ ADMINS: '"admin"' }))).toThrow(/array of usernames/);
  });
});

describe("mergeUserRegistryRecord", () => {
  const base: UserRegistryRecord = {
    accountId: "a@hseri.com",
    displayName: "A",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    lastSeenAt: new Date("2026-01-01T00:00:00Z"),
    authSource: "email",
    disabled: false,
  };

  it("returns incoming when there is no existing row", () => {
    expect(mergeUserRegistryRecord(undefined, base)).toEqual(base);
  });

  it("preserves createdAt and authSource on upsert", () => {
    const incoming: UserRegistryRecord = {
      accountId: "a@hseri.com",
      displayName: "Alice",
      createdAt: new Date("2026-08-01T00:00:00Z"),
      lastSeenAt: new Date("2026-08-09T12:00:00Z"),
      authSource: "password",
      disabled: true,
    };
    expect(mergeUserRegistryRecord(base, incoming)).toEqual({
      accountId: "a@hseri.com",
      displayName: "Alice",
      createdAt: base.createdAt,
      lastSeenAt: incoming.lastSeenAt,
      authSource: "email",
      disabled: true,
    });
  });
});
