import type { ProviderMode } from "@growfun/domain";
import type { LlmTarget } from "./llm/structured-client.js";
import type { PlanningTarget } from "./wiring.js";

const env = process.env;

function providerMode(name: string, fallback: ProviderMode): ProviderMode {
  const value = env[name] ?? fallback;
  if (value !== "memory" && value !== "openai" && value !== "open_source") {
    throw new Error(`Unsupported ${name}: ${value} (expected memory | openai | open_source)`);
  }
  return value;
}

const ragProvider = env.RAG_PROVIDER ?? "memory";
if (ragProvider !== "memory" && ragProvider !== "openai") throw new Error(`Unsupported RAG_PROVIDER: ${ragProvider}`);

const reviewMode = env.REVIEW_MODE ?? "auto";
if (reviewMode !== "auto" && reviewMode !== "always" && reviewMode !== "never") {
  throw new Error(`Unsupported REVIEW_MODE: ${reviewMode}`);
}

const generationProvider = providerMode("GENERATION_PROVIDER", "memory");
const reviewProvider = providerMode("REVIEW_PROVIDER", generationProvider);
const assessmentProvider = providerMode("ASSESSMENT_PROVIDER", "memory");
const interactionProvider = providerMode("INTERACTION_PROVIDER", "memory");
// Assistant chat: a small model routes turns; the tutor explains knowledge questions and the open practice item.
const routerProvider = providerMode("ROUTER_PROVIDER", "memory");
const tutorProvider = providerMode("TUTOR_PROVIDER", interactionProvider);

/**
 * Resolve an LLM target for one capability. Each capability can name its own
 * OpenAI model (OPENAI_<CAPABILITY>_MODEL) and falls back to OPENAI_MODEL.
 */
function llmTarget(mode: ProviderMode, capability: string): LlmTarget | null {
  if (mode === "memory") return null;
  if (mode === "openai") {
    const model = env[`OPENAI_${capability}_MODEL`] ?? env.OPENAI_MODEL;
    if (!env.OPENAI_API_KEY || !model) {
      throw new Error(`OPENAI_API_KEY and OPENAI_${capability}_MODEL (or OPENAI_MODEL) are required for ${capability.toLowerCase()} with openai`);
    }
    return { mode: "openai", model };
  }
  const baseURL = env.OPEN_SOURCE_LLM_BASE_URL;
  const model = env[`OPEN_SOURCE_${capability}_MODEL`] ?? env.OPEN_SOURCE_LLM_MODEL;
  if (!baseURL || !model) {
    throw new Error(`OPEN_SOURCE_LLM_BASE_URL and OPEN_SOURCE_LLM_MODEL are required for ${capability.toLowerCase()} with open_source`);
  }
  if (!URL.canParse(baseURL)) throw new Error("OPEN_SOURCE_LLM_BASE_URL must be a valid absolute URL");
  return { mode: "open_source", model, baseURL, apiKey: env.OPEN_SOURCE_LLM_API_KEY, useJsonMode: env.OPEN_SOURCE_LLM_JSON_MODE !== "false" };
}

if (ragProvider === "openai" && (!env.OPENAI_API_KEY || !env.OPENAI_VECTOR_STORE_ID)) {
  throw new Error("OPENAI_API_KEY and OPENAI_VECTOR_STORE_ID are required when RAG_PROVIDER=openai");
}

const planningProvider = env.PLANNING_PROVIDER ?? "memory";
if (planningProvider !== "memory" && planningProvider !== "openai" && planningProvider !== "qwen") {
  throw new Error(`Unsupported PLANNING_PROVIDER: ${planningProvider} (expected memory | openai | qwen)`);
}

/** The planner needs tool calling, so it has its own provider list (OpenAI or Qwen). */
function planningTarget(): PlanningTarget | null {
  if (planningProvider === "memory") return null;
  if (planningProvider === "openai") {
    const model = env.OPENAI_PLANNING_MODEL ?? env.OPENAI_MODEL;
    if (!env.OPENAI_API_KEY || !model) throw new Error("OPENAI_API_KEY and OPENAI_PLANNING_MODEL (or OPENAI_MODEL) are required when PLANNING_PROVIDER=openai");
    return { provider: "openai", model };
  }
  if (!env.QWEN_API_KEY || !env.QWEN_MODEL || !env.QWEN_BASE_URL) {
    throw new Error("PLANNING_PROVIDER=qwen requires QWEN_API_KEY, QWEN_MODEL and a region-matched QWEN_BASE_URL");
  }
  if (new URL(env.QWEN_BASE_URL).protocol !== "https:") throw new Error("QWEN_BASE_URL must use HTTPS");
  return { provider: "qwen", model: env.QWEN_MODEL, apiKey: env.QWEN_API_KEY, baseURL: env.QWEN_BASE_URL };
}

const officialGuide = env.OFFICIAL_GUIDE !== "off";
const learnerHistory = env.LEARNER_HISTORY ?? "file";
if (learnerHistory !== "file" && learnerHistory !== "memory") throw new Error(`Unsupported LEARNER_HISTORY: ${learnerHistory}`);

export const config = {
  port: Number(env.PORT ?? 3000),
  ragProvider,
  openAiVectorStoreId: env.OPENAI_VECTOR_STORE_ID,
  reviewMode,
  generation: llmTarget(generationProvider, "GENERATION"),
  review: llmTarget(reviewProvider, "REVIEW"),
  assessment: llmTarget(assessmentProvider, "ASSESSMENT"),
  interaction: llmTarget(interactionProvider, "INTERACTION"),
  router: llmTarget(routerProvider, "ROUTER"),
  tutor: llmTarget(tutorProvider, "TUTOR"),
  planning: planningTarget(),
  officialGuide,
  learnerHistory,
} as const;
