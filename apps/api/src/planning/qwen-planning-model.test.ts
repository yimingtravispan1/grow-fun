import { describe, expect, it } from "vitest";
import { createQwenPlanningModel } from "./learning-planner.js";

describe("Qwen planning adapter", () => {
  it("uses a separate key/endpoint and compatible tool parameters", async () => {
    let body: Record<string, any> = {};
    let url = "", authorization = "";
    const fakeFetch: typeof fetch = async (input, init) => {
      const request = new Request(input, init);
      url = request.url; authorization = request.headers.get("authorization") ?? "";
      body = await request.json();
      return new Response(JSON.stringify({ model: "qwen-test-snapshot", usage: { prompt_tokens: 123, completion_tokens: 45 }, choices: [{ finish_reason: "tool_calls", message: {
        role: "assistant", content: null, tool_calls: [{ id: "qwen-call", type: "function",
          function: { name: "submit_plan", arguments: "{}" } }],
      } }] }), { status: 200, headers: { "Content-Type": "application/json", "x-request-id": "test-qwen-request" } });
    };
    const model = createQwenPlanningModel({ model: "qwen-plus", apiKey: "test-qwen-key",
      baseURL: "https://example.test/compatible-mode/v1", fetch: fakeFetch });
    const result = await model([{ role: "user", content: "规划阅读" }], ["submit_plan"]);
    expect(url).toBe("https://example.test/compatible-mode/v1/chat/completions");
    expect(authorization).toBe("Bearer test-qwen-key");
    expect(body.model).toBe("qwen-plus");
    expect(body.tool_choice).toBe("auto");
    expect(body.enable_thinking).toBe(false);
    expect(body.max_tokens).toBe(5000);
    expect(body).not.toHaveProperty("max_completion_tokens");
    expect(body.tools.every((t: any) => t.function.strict === undefined)).toBe(true);
    expect(body.tools.find((t: any) => t.function.name === "submit_plan").function.parameters.properties.tasks.maxItems).toBe(3);
    expect(body.tools.map((t: any) => t.function.name)).toEqual(["submit_plan"]);
    expect(body.tools[0].function.parameters.properties).not.toHaveProperty("rationale");
    expect(result.calls[0]?.name).toBe("submit_plan");
    expect(result.meta).toEqual({ model: "qwen-test-snapshot", inputTokens: 123, outputTokens: 45, requestId: "test-qwen-request" });
  });
  it("requires explicit credentials instead of falling back to the OpenAI key", () => {
    expect(() => createQwenPlanningModel({ model: "qwen-plus", apiKey: "", baseURL: "https://example.test" })).toThrow("required");
    expect(() => createQwenPlanningModel({ model: "qwen-plus", apiKey: "test", baseURL: "http://example.test" })).toThrow("HTTPS");
  });
  it("narrows the submission contract to retrieved targets and actual record IDs", async () => {
    let body: Record<string, any> = {};
    const model = createQwenPlanningModel({ model: "qwen-plus", apiKey: "test", baseURL: "https://example.test/v1",
      fetch: async (input, init) => {
        body = await new Request(input, init).json();
        return new Response(JSON.stringify({ model: "test", choices: [{ finish_reason: "stop", message: { role: "assistant", content: "test" } }] }),
          { status: 200, headers: { "Content-Type": "application/json" } });
      } });
    await model([{ role: "user", content: "test" }], ["submit_plan"], { taskType: null, skill: "inference", minutes: 5, recordIds: [],
      retrievedTargets: [{ taskType: "academic_passage", skill: "inference" }] });
    const task = body.tools[0].function.parameters.properties.tasks.items;
    expect(task.properties.taskType.enum ?? [task.properties.taskType.const]).toEqual(["academic_passage"]);
    expect(task.properties.skill.enum ?? [task.properties.skill.const]).toEqual(["inference"]);
    expect(task.properties.memoryRecordIds.maxItems).toBe(0);
    expect(task.properties.minutes.maximum).toBe(5);
    expect(task.properties).not.toHaveProperty("evidenceIds");
  });
});
