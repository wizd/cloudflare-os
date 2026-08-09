import { describe, expect, it } from "vitest";
import { getDefaultLlmModel } from "../src/default-llm.js";

function env(overrides: Partial<Cloudflare.Env> = {}): Cloudflare.Env {
  return overrides as Cloudflare.Env;
}

describe("getDefaultLlmModel", () => {
  it("returns null when neither BASE_URL nor MODEL is set", () => {
    expect(getDefaultLlmModel(env())).toBeNull();
  });

  it("returns null when only BASE_URL is set", () => {
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "https://llm.example.com/v1",
    }))).toBeNull();
  });

  it("returns null when only MODEL is set", () => {
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_MODEL: "qwen3-coder",
    }))).toBeNull();
  });

  it("returns null when BASE_URL / MODEL are whitespace-only", () => {
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "   ",
      DEFAULT_LLM_MODEL: "qwen3-coder",
    }))).toBeNull();
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "https://llm.example.com/v1",
      DEFAULT_LLM_MODEL: "  ",
    }))).toBeNull();
  });

  it("builds a built-in openai-compatible model with defaults", () => {
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "https://llm.example.com/v1",
      DEFAULT_LLM_MODEL: "qwen3-coder",
    }))).toEqual({
      profile: { type: "agent", id: "qwen3-coder", name: "qwen3-coder" },
      config: {
        provider: "openai-compatible",
        model: "qwen3-coder",
        apiToken: "",
        apiUrl: "https://llm.example.com/v1",
        contextWindow: 128_000,
        outputLimit: 4096,
      },
    });
  });

  it("uses MODEL_NAME for the display name and forwards optional fields", () => {
    expect(getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: " https://llm.example.com/v1 ",
      DEFAULT_LLM_MODEL: " qwen3-coder ",
      DEFAULT_LLM_MODEL_NAME: " Qwen3 Coder ",
      DEFAULT_LLM_API_KEY: "sk-test",
      DEFAULT_LLM_CONTEXT_WINDOW: "262144",
      DEFAULT_LLM_MAX_TOKENS: "8192",
    }))).toEqual({
      profile: { type: "agent", id: "qwen3-coder", name: "Qwen3 Coder" },
      config: {
        provider: "openai-compatible",
        model: "qwen3-coder",
        apiToken: "sk-test",
        apiUrl: "https://llm.example.com/v1",
        contextWindow: 262144,
        outputLimit: 8192,
      },
    });
  });

  it("rejects non-positive CONTEXT_WINDOW / MAX_TOKENS", () => {
    expect(() => getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "https://llm.example.com/v1",
      DEFAULT_LLM_MODEL: "qwen3-coder",
      DEFAULT_LLM_CONTEXT_WINDOW: "0",
    }))).toThrow(/DEFAULT_LLM_CONTEXT_WINDOW/);

    expect(() => getDefaultLlmModel(env({
      DEFAULT_LLM_BASE_URL: "https://llm.example.com/v1",
      DEFAULT_LLM_MODEL: "qwen3-coder",
      DEFAULT_LLM_MAX_TOKENS: "nope",
    }))).toThrow(/DEFAULT_LLM_MAX_TOKENS/);
  });
});
