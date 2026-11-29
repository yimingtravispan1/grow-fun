# GrowFun

GrowFun 是面向**雅思 / 托福**考生的 AI 助教，目标是做成老师的“数字分身”。主界面是一个对话框：学生说想练什么，助教参考老师的建议、官方指南和学生自己的练习记录来安排练习；开始做题后，界面切换为考试形式的作答页，对话框变成浮动面板，随时可以继续问。

需求分析、目标架构与 Agent 编排方案见 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 现在能做什么

- **助教对话 → 练习计划**：托福阅读的规划 Agent 通过工具调用检索 ETS 官方指南，读取学生上下文，给出可调整的计划；确认后可以生成原创练习，或做一组本地 ETS 官方填词。
- **专项练习**：雅思 7 种、托福 2026 12 种题型，按真实格式出题。客观题由服务端程序判分，答案不会下发到浏览器。写作和口语按各评分维度估分，并引用学生原文作为证据。
- **对练**：口语模拟考官和语言助手，都会参考学生的学习简报。
- **学习记录**：客观题结果、写作 / 口语评估、完成的对练都会写入该学生的历史，下一次规划和对练会用到。

## 仓库结构

- `apps/web`：React/Vite 客户端（助教对话、练习界面、对练）
- `apps/api`：Fastify API
  - `planning/`：规划 Agent，以及计划转练习
  - `practice/`：出题编排、官方题库
  - `assessment/`：判分与评估
  - `interaction/`：对练会话
  - `learner/`：学习历史与学习者上下文
  - `knowledge/`：备考资料、OG、组合检索
  - `wiring.ts`：唯一的组装点
- `packages/domain`：与模型供应商无关的题型目录、Zod 契约与接口
- `scripts/`：OG 文本抽取、向量化、检索评测、规划真实模型验收
- `docs/`：架构、蓝图、流程、OG 评测、验证假设、待办
- `local-data/`（git 忽略）：版权材料与私有数据，见下文

## 本地运行（不需要 API key）

```bash
npm install
npm run start:api:memory
```

在另一个终端运行：

```bash
npm run dev:web
```

然后打开 `http://127.0.0.1:5173`。memory 模式使用确定性的种子题和规则；规划显示为“规则演示”。

## 接入真实模型

按能力分别选择提供方，变量含义见 `.env.example`：

| 能力 | 提供方变量 | 可选值 |
|---|---|---|
| 规划 Agent | `PLANNING_PROVIDER` | memory / openai / qwen |
| 出题、审核 | `GENERATION_PROVIDER`、`REVIEW_PROVIDER` | memory / openai / open_source |
| 写作、口语评估 | `ASSESSMENT_PROVIDER` | memory / openai / open_source |
| 对练 | `INTERACTION_PROVIDER` | memory / openai / open_source |
| 助教对话轮次路由（小模型） | `ROUTER_PROVIDER` | memory / openai / open_source |
| 知识问答、练习中题目讲解 | `TUTOR_PROVIDER`（默认同 `INTERACTION_PROVIDER`） | memory / openai / open_source |

## local-data/

```text
local-data/
  sources/        原始 PDF（OG、Practice Test）
  rag/og-text/    抽取的 OG 单元、片段和向量（npm run rag:embed）
  question-bank/  官方题组（答案键只留在服务端）
  learners/       学习历史（每个学生一个 JSONL 文件）
```

可以用 `LOCAL_DATA_DIR` 改到其他位置。目录里的内容都不进入 Git。官方材料只在本机使用，接口只接受本机连接。

## 检查

```bash
npm run typecheck
npm test
npm run build:web
```

贡献规则见 [CONTRIBUTING_FOR_AI.md](CONTRIBUTING_FOR_AI.md)。
