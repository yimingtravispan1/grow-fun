# Founder Validation Document

Status: Draft v0.3
Owner: Founder
Last updated: 2026-12-07

This document tracks evidence, not opinions. An assumption is not validated until an observable result and decision are recorded.

## 1. Working thesis

Chinese-speaking IELTS and TOEFL candidates, and the teachers who prepare them, will use an exam-prep agent that knows the learner's background and progress, follows the goals, homework and plan the teacher sets from their own courseware, chooses or generates the right practice items, and answers English questions during practice. Human feedback and personalised item selection are slow and expensive; the agent extends the teacher. Basic English conversation practice is a side task and not part of the thesis.

Everything in this thesis is unvalidated. The previous children's pronunciation hypothesis (v0.1) was retired on 2026-11-19 without pilot evidence. Its assumption register is archived in git history.

## 2. North-star validation question

Will exam candidates voluntarily complete writing or speaking practice with GrowFun feedback several times per week, and do they find the band estimates credible enough to act on?

## 3. Assumption register

| ID | Assumption | Risk | Evidence required | Status |
|---|---|---:|---|---|
| B1 | A specific candidate segment struggles to get timely writing/speaking feedback | Critical | 10+ interviews with recent, concrete examples and current workarounds | Unvalidated |
| B2 | Criterion-level feedback in Chinese is more useful than English-only feedback | High | Interview and A/B preference evidence | Unvalidated |
| B3 | GrowFun band estimates are close enough to human markers to be trusted | Critical | Calibration set: estimates within a pre-registered tolerance of certified markers | Unvalidated |
| B4 | Learners revise and resubmit after feedback | High | ≥40% of assessed responses followed by a revision in pilot | Unvalidated |
| B5 | Mock speaking interactions increase weekly practice | Medium | Pilot comparison of practice days with/without interaction use | Unvalidated |
| B6 | Candidates will pay before their test date | High | Price test, deposit or pre-order conversion | Unvalidated |
| B7 | Teachers will upload courseware and confirm agent-proposed goals, homework and plans | Critical | Teacher interviews plus a concierge test where teachers send real materials | Unvalidated |
| B8 | Learners complete more practice when items follow the teacher's plan and their own progress than when they pick tasks themselves | High | Pilot comparison of completion and return rate | Unvalidated |
| B9 | Teachers trust items the agent retrieves or generates enough to assign them | High | Teacher review of a sample: accept / edit / reject rates | Unvalidated |

## 4. Experiment sequence

### E1: Candidate interviews

- 12–15 candidates within 3 months of a test date.
- Ask about recent preparation behaviour, feedback sources and spending.
- **Pass condition:** at least 8 describe the same feedback gap and an active, costly workaround.

### E1b: Teacher interviews and concierge courseware test

- 5–8 IELTS/TOEFL teachers or tutors.
- Ask what materials they already use, how they set homework and how they track progress.
- Concierge: take their real courseware, produce goals, homework and items by hand or with the demo, and record what they change.
- **Pass condition:** at least 4 send real material and would assign the resulting items.

### E2: Calibration study

- Collect 50+ essays and speaking transcripts with scores from certified markers. Obtain consent and anonymise.
- Pre-register the tolerance (e.g. within ±0.5 IELTS band on 70% of responses) before running the assessor.
- **Pass condition:** meets the tolerance with both the chosen production model and its fallback.

### E3: Instrumented pilot

- 20–30 candidates for 3–4 weeks.
- Measure active practice days, responses assessed, revisions, interaction sessions, "helpful" feedback rate and drop-off reasons.
- Finalise thresholds before recruitment.

### E4: Commitment test

- Present a clearly stated price before exposure. Segment by exam and target band.

## 5. Measurement dictionary

- **Active learner:** completes at least one assessed response or a full objective item in a week.
- **Revision:** a resubmission of the same item after receiving an assessment.
- **Credible estimate:** learner reports the band as "about right" and the calibration study supports it.

## 6. Evidence log

| Date | Experiment | Observation | Confidence | Decision | Owner |
|---|---|---|---|---|---|
| 2026-11-19 | — | Product direction changed to IELTS/TOEFL; no evidence collected yet | Low | Begin E1 and E2 | Founder |
| 2026-12-07 | — | Core reframed as a teacher-driven exam-prep agent; basic English conversation becomes a side task; no evidence collected yet | Low | Add B7–B9 and E1b | Founder |

## 7. Stop and pivot conditions

- Interviews do not converge on a feedback gap after two well-defined segments.
- Calibration cannot reach the pre-registered tolerance.
- Learners do not revise after feedback, or rate it unhelpful.

## 8. Change log

- v0.1: Children's pronunciation hypotheses and experiments.
- v0.2: Replaced with IELTS/TOEFL exam-prep hypotheses, calibration study and pilot plan.
- v0.3: Reframed as a teacher-driven exam-prep agent; added teacher assumptions B7–B9 and experiment E1b.
