import type {
  AssistantTurnRequestInput,
  AssistantTurnResponse,
  InteractionSession,
  LearnerPracticeSet,
  LearningPlan,
  ObjectiveResult,
  PracticeSetRequestInput,
  ResponseAssessment,
  SupportLanguage,
} from "@growfun/domain";

const API_URL = import.meta.env.VITE_API_URL ?? "http://127.0.0.1:3000";

/**
 * Local demo identity. All practice, assessments and conversations are recorded
 * under this learner so the assistant can use them. Production must take the
 * learner from authentication, never from the client.
 */
export const LEARNER_ID = "demo-toefl";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: { error?: string; reason?: string },
  ) {
    super(body.reason ?? body.error ?? `HTTP ${status}`);
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, json);
  return json as T;
}

export const api = {
  generateSet: (request: PracticeSetRequestInput) => post<LearnerPracticeSet>("/v1/practice-sets", { ...request, learnerId: LEARNER_ID }),
  assistantTurn: (body: Omit<AssistantTurnRequestInput, "learnerId">) => post<AssistantTurnResponse>("/v1/assistant/turns", { ...body, learnerId: LEARNER_ID }),
  plan: (body: { learnerId: string; prompt: string; minutesAvailable: number; messages: Array<{ role: "user" | "assistant"; content: string }> }) =>
    post<LearningPlan & { offersOfficialSet: boolean }>("/v1/plans", body),
  planPracticeSet: (planId: string, source: "generated" | "official", supportLanguage: SupportLanguage) =>
    post<LearnerPracticeSet>(`/v1/plans/${planId}/practice-set`, { source, supportLanguage }),
  checkObjective: (setId: string, itemId: string, answers: Array<{ questionId: string; response: string }>) =>
    post<ObjectiveResult>(`/v1/practice-sets/${setId}/items/${itemId}/objective`, { answers }),
  assessResponse: (setId: string, itemId: string, response: string, source: "typed" | "speech_transcript") =>
    post<{ assessment: ResponseAssessment; sampleResponse: string | null }>(`/v1/practice-sets/${setId}/items/${itemId}/response`, {
      response,
      source,
    }),
  startInteraction: (body: object) => post<InteractionSession>("/v1/interactions", { ...body, learnerId: LEARNER_ID }),
  sendTurn: (sessionId: string, text: string, inputMode: "typed" | "speech_transcript") =>
    post<InteractionSession>(`/v1/interactions/${sessionId}/turns`, { text, inputMode }),
  feedback: (targetId: string, helpful: boolean) => post<{ accepted: boolean }>("/v1/feedback", { targetId, helpful }),
};
