import type { PracticeTutorAgent } from "@growfun/domain";
import { tutorAgentResultSchema } from "@growfun/domain";
import OpenAI from "openai";
import { tutorSystemInstruction, tutorUserPayload } from "./tutor-prompt.js";

export function createOpenSourceTutorAgent(options: {
  apiKey: string | undefined;
  baseURL: string;
  model: string;
  useJsonMode: boolean;
}): PracticeTutorAgent {
  const client = new OpenAI({
    apiKey: options.apiKey || "not-required",
    baseURL: options.baseURL.replace(/\/$/, ""),
  });
  return {
    mode: "open_source",
    modelVersion: options.model,
    async respond(input) {
      const completion = await client.chat.completions.create({
        model: options.model,
        messages: [
          { role: "system", content: `${tutorSystemInstruction} 只返回包含 intent、confidence、reply 的 JSON object。` },
          { role: "user", content: tutorUserPayload(input) },
        ],
        ...(options.useJsonMode ? { response_format: { type: "json_object" as const } } : {}),
      });
      const content = completion.choices[0]?.message.content;
      if (!content) throw new Error("The open-source tutor agent returned no content.");
      const withoutFence = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
      return tutorAgentResultSchema.parse(JSON.parse(withoutFence));
    },
  };
}
