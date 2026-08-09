import { describe, expect, it } from "vitest";
import {
  getSignupEmailDomains,
  isSignupEmailAllowed,
  isPasswordAuthEnabled,
} from "../src/auth/config.js";
import { getSmtpConfig, isEmailSignupConfigured } from "../src/auth/smtp-config.js";

function env(partial: Record<string, string | undefined>): Cloudflare.Env {
  return partial as unknown as Cloudflare.Env;
}

describe("getSignupEmailDomains", () => {
  it("returns empty when unset", () => {
    expect(getSignupEmailDomains(env({}))).toEqual([]);
  });

  it("parses comma-separated domains, strips @, lowercases, trims", () => {
    expect(getSignupEmailDomains(env({
      SIGNUP_EMAIL_DOMAINS: " Hseri.com, @HSERI.CN , ",
    }))).toEqual(["hseri.com", "hseri.cn"]);
  });
});

describe("isSignupEmailAllowed", () => {
  it("allows any email when the allowlist is empty", () => {
    expect(isSignupEmailAllowed(env({}), "anyone@gmail.com")).toBe(true);
  });

  it("exact-matches the domain after @", () => {
    const e = env({ SIGNUP_EMAIL_DOMAINS: "hseri.com,hseri.cn" });
    expect(isSignupEmailAllowed(e, "you@hseri.com")).toBe(true);
    expect(isSignupEmailAllowed(e, "YOU@HSERI.CN")).toBe(true);
    expect(isSignupEmailAllowed(e, "you@gmail.com")).toBe(false);
  });

  it("does not match subdomains", () => {
    const e = env({ SIGNUP_EMAIL_DOMAINS: "hseri.com" });
    expect(isSignupEmailAllowed(e, "you@mail.hseri.com")).toBe(false);
  });

  it("rejects identifiers without @", () => {
    const e = env({ SIGNUP_EMAIL_DOMAINS: "hseri.com" });
    expect(isSignupEmailAllowed(e, "admin")).toBe(false);
  });
});

describe("isPasswordAuthEnabled (unchanged)", () => {
  it("stays on when DISABLE_PASSWORD_AUTH is set but no auth gatekeepers", () => {
    expect(isPasswordAuthEnabled(env({ DISABLE_PASSWORD_AUTH: "true" }))).toBe(true);
  });

  it("turns off only with both DISABLE_PASSWORD_AUTH and AUTH_GATEKEEPERS", () => {
    expect(isPasswordAuthEnabled(env({
      DISABLE_PASSWORD_AUTH: "true",
      AUTH_GATEKEEPERS: "google",
    }))).toBe(false);
  });
});

describe("getSmtpConfig / isEmailSignupConfigured", () => {
  it("is off when SMTP is incomplete", () => {
    expect(isEmailSignupConfigured(env({ SMTP_HOST: "smtp.example.com" }))).toBe(false);
    expect(getSmtpConfig(env({ SMTP_HOST: "smtp.example.com" }))).toBeNull();
  });

  it("parses a full SMTP config with defaults", () => {
    const cfg = getSmtpConfig(env({
      SMTP_HOST: "smtp.qiye.aliyun.com",
      SMTP_USER: "noreply@hseri.com",
      SMTP_PASS: "secret",
      EMAIL_FROM: "Bot <noreply@hseri.com>",
    }));
    expect(cfg).toEqual({
      host: "smtp.qiye.aliyun.com",
      port: 465,
      secure: true,
      user: "noreply@hseri.com",
      pass: "secret",
      from: "Bot <noreply@hseri.com>",
    });
    expect(isEmailSignupConfigured(env({
      SMTP_HOST: "smtp.qiye.aliyun.com",
      SMTP_USER: "noreply@hseri.com",
      SMTP_PASS: "secret",
      EMAIL_FROM: "Bot <noreply@hseri.com>",
    }))).toBe(true);
  });

  it("honors explicit port and SMTP_SECURE=false", () => {
    const cfg = getSmtpConfig(env({
      SMTP_HOST: "smtp.example.com",
      SMTP_PORT: "587",
      SMTP_SECURE: "false",
      SMTP_USER: "u",
      SMTP_PASS: "p",
      EMAIL_FROM: "u@example.com",
    }));
    expect(cfg?.port).toBe(587);
    expect(cfg?.secure).toBe(false);
  });
});
