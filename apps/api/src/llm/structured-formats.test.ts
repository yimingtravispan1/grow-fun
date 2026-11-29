import { agentReplySchema, modelAssessmentSchema, practiceDraftSchema, practiceReviewResultSchema } from "@growfun/domain";
import { zodTextFormat } from "openai/helpers/zod";
import { describe, expect, it } from "vitest";

type JsonSchema = { properties?: Record<string, JsonSchema>; items?: JsonSchema; maxItems?: number; anyOf?: unknown[] };

describe("structured-output formats", () => {
  it("converts every model-facing schema to an OpenAI structured-output format", () => {
    for (const [schema, name] of [
      [practiceDraftSchema, "draft"],
      [practiceReviewResultSchema, "review"],
      [modelAssessmentSchema, "assessment"],
      [agentReplySchema, "reply"],
    ] as const) {
      expect(() => zodTextFormat(schema, name)).not.toThrow();
    }
  });

  it("keeps practice limits and the question union in the JSON schema", () => {
    const schema = zodTextFormat(practiceDraftSchema, "draft").schema as JsonSchema;
    const items = schema.properties?.items;
    expect(items?.maxItems).toBe(6);
    expect(items?.items?.properties?.questions?.items?.anyOf).toHaveLength(3);
  });
});
