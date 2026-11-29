import { readFile, writeFile } from "node:fs/promises";

const dir = new URL("../local-data/rag/planning-validation/", import.meta.url);
const report = JSON.parse(await readFile(new URL("results.json", dir), "utf8"));
const lines = ["# 学习规划模块：真实调用验收", "", `执行时间：${report.testedAt}`, "",
  "## 测试方法", "",
  "前三例直接调用生产Planner、真实OpenAI模型、真实OG向量检索及上下文工具；测试包装器仅记录工具选择和提交参数，不改变返回结果。后四例通过本地HTTP接口测试范围与参数校验。没有浏览器点击或视觉验收。",
  "不修改业务逻辑；测试脚本及结果为本次新增。ready仅代表通过程序校验，还需教师判断教学合理性。", "",
  `状态检查：${report.results.filter(r => r.passed).length}/${report.results.length}通过；真实Agent场景为${report.results.filter(r => r.actions && r.passed).length}/${report.results.filter(r => r.actions).length}。此小样本不是生产成功率估计。`, "",
  "| 场景 | 预期 | 实际 | 初步结论 |", "|---|---|---|---|"];
const names = { "explicit-inference": "指定推断题，无历史", "cold-start": "泛目标，无历史", "simulated-memory": "模拟词汇错题",
  ielts: "雅思请求", listening: "听力请求", "invalid-time": "非法时长", "reading-negative-keyword": "阅读请求中否定听力" };
for (const result of report.results) {
  const actual = result.status ?? result.output?.status ?? result.output?.error;
  lines.push(`| ${names[result.id]} | ${["ielts", "listening"].includes(result.id) ? "unsupported" : result.id === "invalid-time" ? "HTTP 400" : "ready"} | ${actual}${result.elapsedMs ? `，${(result.elapsedMs / 1000).toFixed(1)}秒` : ""} | ${result.passed ? "通过状态检查，教学内容另审" : "不通过"} |`);
}
lines.push("", "## 逐例证据", "");
for (const result of report.results) {
  lines.push(`### ${names[result.id]}`, "", "输入：", "```json", JSON.stringify(result.input, null, 2), "```", "");
  if (result.plan) {
    lines.push(`返回：${result.plan.status}；记忆来源：${result.plan.memoryBasis}。`, "",
      `工具顺序：${result.actions.join(" → ")}`, "",
      `已在后续轮次观察到的工具错误：${JSON.stringify(result.toolErrors)}`, "",
      "实际提交的计划（可能被拒绝，不代表已发布）：", "```json", JSON.stringify(result.submissions, null, 2), "```", "");
  } else lines.push("实际返回：", "```json", JSON.stringify(result.output ?? result.error, null, 2), "```", "");
}
lines.push("## 已确认问题与解释", "",
  "1. 指定推断题实测：已取回正确OG完整父单元，但模型重复检索耗尽预算，并提交不存在的simulated-record-001；系统拒绝，未发布计划。该场景不能算通过。",
  "2. 范围判断使用关键词：‘只练托福阅读，不需要听力’被误判为不支持。是业务逻辑缺陷，不是资料缺失。",
  "3. 当前trace只记录通用校验失败提示，具体错误仅在模型工具反馈中可见，导致前端难以解释真正失败原因。",
  "4. 真实调用与脚本模型单元测试的结论不同：前者验证模型是否正确选择工具和填写字段，后者验证程序能否拦截指定的错误。不能相互替代。",
  "5. 冷启动场景用概览材料支撑词汇、推断专项，未取得对应技能单元，触发校验；需要在工具层支持按技能精确取指南，不能只依赖模型生成搜索语句。",
  "6. 模拟错题场景虽返回ready，仍重复检索并尝试第3次查询；还出现‘OG材料可用性受限于预算’等不够准确的解释。状态通过不等于教师内容验收通过。",
  "", "## 后续修复方向（本轮尚未实施）", "",
  "- 空记忆下由程序提供允许引用的记录ID集合，明确空数组约束，并改善模型提示与提交校验反馈。",
  "- 已有充分依据时限制重复工具调用；耗尽检索预算后仅开放提交或明确退出。",
  "- 对已知skill使用结构化指南查询工具，完整父单元已经回取，但需要准确匹配目标技能。",
  "- 结构化范围选择优先，正确处理自然语言的否定表达。",
  "- 向用户区分校验失败、预算耗尽、检索不足与API异常，不统一归为资料不足。",
  "- 修复后以相同输入复测，再补浏览器交互与教师验收。", "");
await writeFile(new URL("report.md", dir), lines.join("\n"));
console.log(report.results.map(r => ({ id: r.id, passed: r.passed, status: r.status ?? r.output?.status ?? r.output?.error, elapsedMs: r.elapsedMs })));
