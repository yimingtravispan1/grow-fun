import type {
  ActivityAnswerResult,
  LessonPlan,
  TutorChatRequest,
  TutorChatResponse,
  TutorMessage,
  TutorNextStep,
} from "@growfun/domain";
import { useEffect, useRef, useState } from "react";

type Phase = "answering" | "discussing" | "finished";
type ChatEntry = TutorMessage & { intent?: TutorChatResponse["intent"] };

const quickQuestions = ["为什么是这个答案？", "这句话是什么意思？", "懂了"];

function speak(text: string, language: string) {
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = language;
  utterance.rate = 0.76;
  window.speechSynthesis.speak(utterance);
}

function greeting(result: ActivityAnswerResult) {
  const lead = result.correct === false ? "没关系，错题最值得弄明白。" : "做得好！";
  return `${lead}关于这道题有什么不明白的，都可以问我，比如答案、单词或句子的意思。没有问题的话，可以直接进入下一题。`;
}

export function LessonPlayer({ lesson, apiUrl, onExit }: { lesson: LessonPlan; apiUrl: string; onExit: () => void }) {
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>("answering");
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<ActivityAnswerResult | null>(null);
  const [results, setResults] = useState<ActivityAnswerResult[]>([]);
  const [messages, setMessages] = useState<ChatEntry[]>([]);
  const [draft, setDraft] = useState("");
  const [nextStep, setNextStep] = useState<TutorNextStep>("await_question");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const activity = lesson.activities[index]!;
  const isLast = index === lesson.activities.length - 1;
  const isOpenTask = activity.type === "guided_speaking";

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages]);

  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${apiUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) throw new Error(String(res.status));
    return (await res.json()) as T;
  }

  async function submitAnswer() {
    if (!response.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const checked = await post<ActivityAnswerResult>("/v1/lessons/answer", {
        lessonId: lesson.id,
        activityId: activity.id,
        response: response.trim(),
      });
      setResult(checked);
      setResults((current) => [...current, checked]);
      setMessages([{ role: "tutor", content: greeting(checked) }]);
      setNextStep("await_question");
      setPhase("discussing");
    } catch {
      setError("提交失败。课程只保存在 API 进程内存中，如果 API 重启过，请重新生成课程。");
    } finally {
      setBusy(false);
    }
  }

  function goNext() {
    if (isLast) {
      setPhase("finished");
      return;
    }
    setIndex((value) => value + 1);
    setResponse("");
    setResult(null);
    setMessages([]);
    setDraft("");
    setNextStep("await_question");
    setError(null);
    setPhase("answering");
  }

  async function sendMessage(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    const history = messages.map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { role: "learner", content: message }]);
    setDraft("");
    setBusy(true);
    setError(null);
    try {
      const request: TutorChatRequest = {
        lessonId: lesson.id,
        activityId: activity.id,
        learnerResponse: response.trim(),
        history: history.slice(-24),
        message,
      };
      const turn = await post<TutorChatResponse>("/v1/lessons/tutor", request);
      setMessages((current) => [...current, { role: "tutor", content: turn.reply, intent: turn.intent }]);
      setNextStep(turn.nextStep);
      if (turn.nextStep === "advance") window.setTimeout(goNext, 700);
      if (turn.nextStep === "end_lesson") window.setTimeout(() => setPhase("finished"), 900);
    } catch {
      setError("AI 讲解暂时不可用，你仍然可以继续下一题或结束本节练习。");
    } finally {
      setBusy(false);
    }
  }

  if (phase === "finished") {
    const closed = results.filter(({ correct }) => correct !== null);
    const correctCount = closed.filter(({ correct }) => correct).length;
    return (
      <section className="lesson-player finished-card" aria-labelledby="lesson-finished-title">
        <span className="eyebrow">本节练习结束</span>
        <h1 id="lesson-finished-title">{lesson.title}</h1>
        <div className="finish-stats">
          <div><strong>{results.length}/{lesson.activities.length}</strong><span>完成练习</span></div>
          <div><strong>{closed.length ? `${correctCount}/${closed.length}` : "—"}</strong><span>选择题答对</span></div>
          <div><strong>{results.length - closed.length}</strong><span>开放表达</span></div>
        </div>
        <p>{lesson.parentNote}</p>
        <button className="primary-button" onClick={onExit} type="button">返回课程</button>
      </section>
    );
  }

  const decisionVisible = phase === "discussing" && nextStep === "offer_continue_or_exit";

  return (
    <section className="lesson-player" aria-labelledby="player-title">
      <div className="player-header">
        <button className="text-button" onClick={onExit} type="button">← 返回课程</button>
        <span>{index + 1} / {lesson.activities.length}</span>
      </div>
      <div className="player-steps" aria-hidden="true">
        {lesson.activities.map((item, itemIndex) => (
          <i className={itemIndex < index ? "done" : itemIndex === index ? "current" : ""} key={item.id} />
        ))}
      </div>

      <div className="player-grid">
        <article className="player-activity">
          <small>{activity.title} · {activity.durationMinutes} 分钟</small>
          <h1 id="player-title">{activity.question}</h1>
          <p>{activity.instruction}</p>
          <div className="stimulus-box">
            <button aria-label="播放题目音频" onClick={() => speak(activity.stimulus, lesson.request.accent)} type="button">▶</button>
            <span>{phase === "answering" ? "点击播放，先听再作答" : activity.stimulus}</span>
          </div>

          {isOpenTask ? (
            <>
              <div className="language-support">{activity.languageSupport.map((support) => <span key={support}>{support}</span>)}</div>
              <label className="field-label" htmlFor="open-response">孩子的回答（由家长记录）</label>
              <textarea
                disabled={phase !== "answering"}
                id="open-response"
                maxLength={300}
                onChange={(event) => setResponse(event.target.value)}
                placeholder="例如：I would like an apple, please."
                rows={3}
                value={response}
              />
            </>
          ) : (
            <div className="player-choices">
              {activity.choices.map((choice) => {
                const state =
                  phase === "answering"
                    ? response === choice ? "selected" : ""
                    : choice === result?.referenceAnswer ? "correct" : choice === response ? "wrong" : "";
                return (
                  <button
                    className={state}
                    disabled={phase !== "answering"}
                    key={choice}
                    onClick={() => setResponse(choice)}
                    type="button"
                  >
                    {choice}
                  </button>
                );
              })}
            </div>
          )}

          {phase === "answering" ? (
            <>
              {error ? <div className="inline-error">{error}</div> : null}
              <button className="primary-button submit-answer" disabled={busy || !response.trim()} onClick={submitAnswer} type="button">
                {busy ? "提交中…" : "提交答案"}
              </button>
            </>
          ) : result ? (
            <div className={`answer-result ${result.correct === false ? "wrong" : "correct"}`}>
              <strong>{result.feedback}</strong>
              <p>{isOpenTask ? `示例回答：${result.referenceAnswer}` : `正确答案：${result.referenceAnswer}`}</p>
              <p>{result.explanation}</p>
            </div>
          ) : null}
        </article>

        <aside className={`tutor-panel ${phase === "discussing" ? "" : "locked"}`} aria-label="AI 讲解对话">
          <div className="tutor-heading">
            <span className="tutor-avatar">G</span>
            <div><strong>AI 讲解</strong><small>只回答与本题有关的问题</small></div>
          </div>

          {phase === "answering" ? (
            <p className="tutor-placeholder">提交答案后，可以在这里问关于这道题的任何问题。</p>
          ) : (
            <>
              <div className="tutor-messages" aria-live="polite">
                {messages.map((entry, entryIndex) => (
                  <div className={`bubble ${entry.role} ${entry.intent === "off_topic" ? "filtered" : ""}`} key={entryIndex}>
                    {entry.intent === "off_topic" ? <small>已过滤：与本题无关</small> : null}
                    {entry.content}
                  </div>
                ))}
                {busy ? <div className="bubble tutor typing">正在思考…</div> : null}
                <div ref={chatEndRef} />
              </div>

              {decisionVisible ? (
                <div className="decision-row">
                  <button className="primary-button" onClick={goNext} type="button">{isLast ? "完成本节练习" : "继续下一题"}</button>
                  {isLast ? null : <button className="secondary-button" onClick={() => setPhase("finished")} type="button">结束本节练习</button>}
                </div>
              ) : (
                <div className="quick-row">
                  {quickQuestions.map((question) => (
                    <button disabled={busy} key={question} onClick={() => void sendMessage(question)} type="button">{question}</button>
                  ))}
                </div>
              )}

              {error ? <div className="inline-error">{error}</div> : null}
              <form
                className="tutor-input"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendMessage(draft);
                }}
              >
                <input
                  aria-label="向 AI 提问"
                  disabled={busy}
                  maxLength={300}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="问问这道题…"
                  value={draft}
                />
                <button disabled={busy || !draft.trim()} type="submit">发送</button>
              </form>

              <div className="tutor-footer">
                <button className="text-button" onClick={goNext} type="button">{isLast ? "完成本节" : "跳过，下一题"}</button>
                <button className="text-button muted" onClick={() => setPhase("finished")} type="button">结束本节练习</button>
              </div>
            </>
          )}
        </aside>
      </div>
    </section>
  );
}
