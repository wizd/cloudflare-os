import type { AiModelConfig } from "@gadgets/workshop-shared/api";
import type { UserAiModelRecord } from "./user.js";

// Defaults matching getModelTokenLimits() / modelTokenWindow() fallbacks when SUGGESTED_MODELS
// has no entry for the model.
const DEFAULT_CONTEXT_WINDOW = 128_000;
const DEFAULT_MAX_TOKENS = 4096;

function parsePositiveInt(raw: string | undefined, field: string): number | undefined {
  if (raw === undefined || raw.trim() === "") return undefined;
  let value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${field} must be a positive integer, got ${JSON.stringify(raw)}.`);
  }
  return value;
}

/**
 * The deployment's built-in OpenAI-compatible model, or null when DEFAULT_LLM_BASE_URL /
 * DEFAULT_LLM_MODEL are not both set. Never routes through Cloudflare AI Gateway — the base URL
 * is the deployment's own origin (vLLM, SGLang, one-api, LiteLLM, …).
 */
export function getDefaultLlmModel(env: Cloudflare.Env): UserAiModelRecord | null {
  let baseUrl = env.DEFAULT_LLM_BASE_URL?.trim();
  let model = env.DEFAULT_LLM_MODEL?.trim();
  if (!baseUrl || !model) return null;

  let name = env.DEFAULT_LLM_MODEL_NAME?.trim() || model;
  let contextWindow = parsePositiveInt(env.DEFAULT_LLM_CONTEXT_WINDOW, "DEFAULT_LLM_CONTEXT_WINDOW")
      ?? DEFAULT_CONTEXT_WINDOW;
  let outputLimit = parsePositiveInt(env.DEFAULT_LLM_MAX_TOKENS, "DEFAULT_LLM_MAX_TOKENS")
      ?? DEFAULT_MAX_TOKENS;

  let config: AiModelConfig = {
    provider: "openai-compatible",
    model,
    // Empty string means "send no Authorization header" (see getModelDirect).
    apiToken: env.DEFAULT_LLM_API_KEY ?? "",
    apiUrl: baseUrl,
    contextWindow,
    outputLimit,
  };

  return {
    profile: { type: "agent", id: model, name },
    config,
  };
}
