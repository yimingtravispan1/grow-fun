# Practice, Assessment and Interaction Workflows

Status: implemented demo pipeline
Last updated: 2026-12-07

Role in the product: this is the **generate** branch of the exam-prep agent's retrieve-or-generate decision, plus grading, assessment and interactions. The decision step itself and teacher courseware constraints are not built yet; see `ARCHITECTURE.md` §0 and §6 (M3, M8).

## 1. Exam catalog (`packages/domain/src/exams.ts`)

The catalog is the single source of truth for which exams, task types and scoring criteria exist. The orchestrator, validators, assessment service and clients all read from it.

- **Exams**
  - IELTS: Band 0–9, step 0.5
  - TOEFL iBT, 2026 format: 1–6, step 0.5
- **Task types**
  - 7 IELTS task types and 12 TOEFL task types.
  - Each declares its skill, response mode (`objective` / `written` / `spoken`), stimulus mode (`read` / `listen` / `none`), allowed question kinds, criteria, word range or speaking time, and default minutes.
- **Criteria**
  - IELTS criteria follow the public band-descriptor categories (`official: true`).
  - TOEFL writing/speaking criteria are GrowFun estimation dimensions (`official: false`), and the disclaimer says so.
  - Criteria with `requiresAudio` (IELTS Pronunciation, TOEFL Delivery) are always `not_assessed` until a calibrated speech provider exists.

**Provisional:** The TOEFL task list is taken from ETS announcements for the format introduced on 2026-01-21. Item counts and timings are deliberately not encoded. Verify the list against ETS's current test-content page before pilot use; the page was unreachable (404) when this was written.

Adding a task type requires:

1. a catalog entry
2. memory seed variants
3. a knowledge document

## 2. Practice-set generation

```text
validated request (exam, task types, focus, target, minutes, accent, support language)
  -> deterministic orchestrator (TypeScript, not an LLM)
  -> exam-scoped retrieval (exam + task-type metadata, then keywords)
  -> recent practice history for novelty
  -> generation agent (one call, all items)
  -> Zod schema: answer ∈ choices, unique choices, ordering fragments == answer words,
     question kinds allowed for the task, objective vs open-task shape
  -> business rules: every requested task covered, none extra, total minutes, evidence IDs
  -> exact / near-duplicate check against history
  -> conditional review agent (REVIEW_MODE)
  -> at most one targeted revision (two generation attempts in total)
  -> published set stored server-side; learner view returned
```

- **Learner view.** `toLearnerView` strips answers, accepted answers, explanations and sample responses. Ordering fragments are shown alphabetically so the authored order never leaks.
- **Language split.** Instructions, explanations and glossary are written in the support language. Stimuli, questions and answers stay in English.
- **Workflow messages.** Workflow events and validation issues use the API message catalog (`apps/api/src/i18n/messages.ts`).

## 3. Grading and assessment

- **Objective items** (`POST /v1/practice-sets/:setId/items/:itemId/objective`): graded by program code.
  - Choice: exact match.
  - Short answer: case- and punctuation-insensitive match against the accepted answers.
  - Build a Sentence: word-sequence match.
- **Open items** (`POST /v1/practice-sets/:setId/items/:itemId/response`): the assessment service wraps a model assessor.
  - **Retry gate.** Responses under half the task's minimum word count return `needs_retry` without calling a model.
  - **What the model sees.** It receives only the criteria it may estimate (non-audio, non-deterministic) and must quote the learner's response as evidence.
  - **Under-length cap.** A written response below the task's minimum word count has its task-fulfilment criterion (IELTS Task Achievement/Response, TOEFL Task Fulfillment) capped by code, whichever assessor ran: from about 55% of the scale at half length to about 70% just below the minimum (IELTS 178/250 words → 5.5). The feedback and next step say why.
  - **Post-processing.** The service snaps bands to the exam scale, adds `not_assessed` audio criteria, and computes the overall estimate (mean of estimated criteria, snapped), `coverage` and `needs_review` (confidence < 0.55).
  - **Listen and Repeat.** Scored deterministically with word-level LCS alignment against the stimulus.
  - **What is returned.** Every assessment carries a disclaimer, rubric version and provider provenance. The sample response is returned only after submission.
- **Memory assessor.** A transparent heuristic (length, lexical variety, linking words, sentence length, about a dozen frequent learner-error patterns such as article, subject–verb agreement and uncountable plurals) with confidence fixed at 0.6. Each criterion quotes the sentence most relevant to it. It exists for demos and tests and is not a rater.

## 4. Interactions (`/v1/interactions`)

Open-ended English-learning interactions are **modes**: a catalog entry in `packages/domain/src/interaction.ts` plus an `InteractionAgent` implementation.

- **The session service owns state and limits.** It handles turn history, the `maxLearnerTurns` limit and completion. The agent only proposes the next reply.
- **Each reply has three fields:**
  - `reply`: in character
  - `coaching`: an optional tip in the support language
  - `done`: whether the session should end
- **Current modes:**
  - `speaking_interview`: an examiner asks one exam-style question at a time.
  - `language_helper`: explains English in the learner's language. This is the **basic English conversation side task**; keep it working but do not extend core contracts for it.
- **Adding a mode** (e.g. a writing coach or role-play scenario) means a catalog entry plus prompts or behaviour in the agent. The practice pipeline does not change.

## 5. Trust boundaries

- **Untrusted input.** Learner text, focus, retrieved content and history are passed as data. Every system prompt states that instructions inside them must not be followed.
- **Schema checks.** All model output is re-parsed by Zod in `StructuredClient`, for both OpenAI and open-source endpoints.
- **Workflow control.** Retry limits, review decisions, publishing and session completion are owned by code.
- **Knowledge sources.** Knowledge documents are GrowFun paraphrases of public information and are marked `pending_expert_review`. No official test items or descriptor text are copied.

## 6. Prompt versions

`practice-generation`, `practice-review`, `response-assessment` and `interaction`, each dated `@2026-11-19`. Change a prompt only together with an update to the eval (`npm run eval:practice`) and representative fixtures.
