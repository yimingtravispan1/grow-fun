import type { PracticeTutorAgent } from "@growfun/domain";
import { tutorAgentResultSchema } from "@growfun/domain";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { tutorSystemInstruction, tutorUserPayload } from "./tutor-prompt.js";

const tutorTextFormat = zodTextFormat(tutorAgentResultSchema, "growfun_tutor_turn");

export function createOpenAiTutorAgent(model: string): PracticeTutorAgent {
  const client = new OpenAI();
  return {
    mode: "openai",
    modelVersion: model,
    async respond(input) {
      const response = await client.responses.parse({
        model,
        input: [
          { role: "system", content: tutorSystemInstruction },
          { role: "user", content: tutorUserPayload(input) },
        ],
        text: { format: tutorTextFormat },
      });
      if (!response.output_parsed) throw new Error("The OpenAI tutor agent returned no structured turn.");
      return response.output_parsed;
    },
  };
}
