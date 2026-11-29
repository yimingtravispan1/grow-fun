import type { InteractionAgent, InteractionSession, InteractionStart, LearnerBrief, LearnerTurn } from "@growfun/domain";
import { interactionModeCatalog, interactionSessionSchema } from "@growfun/domain";

export class InteractionError extends Error {
  constructor(readonly code: "session_not_found" | "session_completed") {
    super(code);
  }
}

/**
 * Owns session state and turn limits. The agent only proposes the next reply;
 * this service decides when a session is complete.
 */
export function createInteractionService(
  agent: InteractionAgent,
  options: {
    maximumSessions?: number;
    /** Learner background for the agent; failures degrade to no background. */
    learnerBrief?: (learnerId: string) => Promise<LearnerBrief | null>;
    onCompleted?: (session: InteractionSession) => Promise<void>;
  } = {},
) {
  const maximumSessions = options.maximumSessions ?? 500;
  const brief = async (learnerId: string) => {
    try {
      return (await options.learnerBrief?.(learnerId)) ?? null;
    } catch {
      return null;
    }
  };
  const sessions = new Map<string, InteractionSession>();

  function remember(session: InteractionSession) {
    sessions.delete(session.id);
    sessions.set(session.id, session);
    while (sessions.size > maximumSessions) sessions.delete(sessions.keys().next().value!);
    return session;
  }

  return {
    async start(request: InteractionStart) {
      const opening = await agent.open(request, await brief(request.learnerId));
      const now = new Date().toISOString();
      return remember(
        interactionSessionSchema.parse({
          id: `interaction-${crypto.randomUUID()}`,
          request,
          status: "active",
          turns: [{ role: "agent", text: opening.reply, coaching: opening.coaching, at: now }],
          learnerTurns: 0,
          maxLearnerTurns: interactionModeCatalog[request.mode].maxLearnerTurns,
          provenance: { mode: agent.mode, modelVersion: agent.modelVersion },
        }),
      );
    },

    async turn(sessionId: string, turn: LearnerTurn) {
      const session = sessions.get(sessionId);
      if (!session) throw new InteractionError("session_not_found");
      if (session.status === "completed") throw new InteractionError("session_completed");

      const withLearner: InteractionSession = {
        ...session,
        learnerTurns: session.learnerTurns + 1,
        turns: [...session.turns, { role: "learner", text: turn.text, coaching: null, at: new Date().toISOString() }],
      };
      const reply = await agent.respond({ session: withLearner, learnerText: turn.text, learner: await brief(session.request.learnerId) });
      const done = reply.done || withLearner.learnerTurns >= withLearner.maxLearnerTurns;
      const next = remember(
        interactionSessionSchema.parse({
          ...withLearner,
          status: done ? "completed" : "active",
          turns: [...withLearner.turns, { role: "agent", text: reply.reply, coaching: reply.coaching, at: new Date().toISOString() }],
        }),
      );
      if (done) await options.onCompleted?.(next).catch(() => undefined);
      return next;
    },

    get(sessionId: string) {
      return sessions.get(sessionId);
    },
  };
}

export type InteractionService = ReturnType<typeof createInteractionService>;
