# GrowFun

GrowFun is an early-stage AI practice product for **IELTS and TOEFL iBT** candidates. Chinese is the default explanation language; the platform is built so more learner languages and more open-ended English-learning agent interactions can be added without touching the exam pipeline.

The previous parent/child pronunciation flow has been removed. A non-exam learning flow will be redesigned separately.

## What works today

- **Exam practice sets.** The learner picks IELTS or TOEFL, up to four task types, a focus, a target score, the time available and a listening accent. GrowFun generates original items in each task's real format:
  - IELTS: reading, listening, Writing Task 1 and 2, Speaking Parts 1–3
  - TOEFL (2026 format): 12 task types, from Complete the Words to Take an Interview
- **Server-side grading.** Answer keys never reach the browser. Choice, short-answer and Build-a-Sentence questions are graded by program code.
- **Criterion-based feedback for writing and speaking.** Each criterion gets an estimated band, quotes from the learner's own text as evidence, improvements and corrections, in the learner's support language. Pronunciation and delivery are reported as `not_assessed` until a calibrated speech provider exists. TOEFL Listen and Repeat is scored deterministically by word alignment.
- **Open-ended interactions.** A bounded, multi-turn session framework with two modes:
  - a mock speaking examiner (IELTS Part 1/3, TOEFL interview)
  - a language helper that explains English in the learner's own language
- **Support languages.** `zh-CN` (default) and `en`. A new language means one catalog entry in the domain package plus a message catalog in the API and in the web client.

## Repository map

- `packages/domain`: provider-neutral contracts. Exam/task/criterion catalog, practice items, assessments, interactions, support languages.
- `apps/api`: Fastify API containing the orchestrator, validators, knowledge retrieval, assessment service and interaction service, plus adapters for memory, OpenAI and OpenAI-compatible open-source providers.
- `apps/web`: React/Vite client and the reference implementation of the learner flow.
- `apps/mobile`: Expo shell. It currently shows a placeholder while the mobile exam flow is designed.
- `PROJECT_BLUEPRINT.md`: product and architecture source of truth.
- `PRACTICE_WORKFLOW.md`: generation pipeline, grading, assessment and interaction details.
- `FOUNDER_VALIDATION.md`: assumptions and experiments for the exam-prep direction.
- `CONTRIBUTING_FOR_AI.md`: working rules for AI and human contributors.

## Run the demo (no API key needed)

1. Run `npm install` from the repository root.
2. Run `npm run start:api:memory` in one terminal. This starts the API on port 3000.
3. Run `npm run dev:web` in a second terminal.
4. Open `http://127.0.0.1:5173`.

Memory mode uses deterministic seed content: two variants per task type and a heuristic assessor. Because of the novelty gate, generating the same task types repeatedly will eventually fail with a duplicate-content error. Switch to a model provider for unlimited generation.

## Using real models

Each capability chooses its provider independently: `memory`, `openai` or `open_source`.

| Capability | Provider variable | Model variable (falls back to `OPENAI_MODEL` / `OPEN_SOURCE_LLM_MODEL`) |
|---|---|---|
| Practice generation | `GENERATION_PROVIDER` | `OPENAI_GENERATION_MODEL` |
| Practice review | `REVIEW_PROVIDER` (defaults to generation) | `OPENAI_REVIEW_MODEL` |
| Writing/speaking assessment | `ASSESSMENT_PROVIDER` | `OPENAI_ASSESSMENT_MODEL` |
| Interactions | `INTERACTION_PROVIDER` | `OPENAI_INTERACTION_MODEL` |

`REVIEW_MODE` (`auto` | `always` | `never`) controls when the second review model runs. `RAG_PROVIDER=openai` with `OPENAI_VECTOR_STORE_ID` replaces the local knowledge base. See `.env.example`.

Run the fixed evaluation across all 19 task types with the configured providers:

```bash
npm run eval:practice --workspace @growfun/api
```

## Checks

```bash
npm run typecheck
npm test
```
