import type { ExamId, InteractionMode, InteractionSession, SupportLanguage, TaskType } from "@growfun/domain";
import { examDefinitions, interactionModeCatalog, tasksForExam } from "@growfun/domain";
import { useCallback, useState } from "react";
import { api } from "./api";
import type { UiText } from "./i18n";
import { MicIcon, StopIcon } from "./icons";
import { speak, useDictation } from "./speech";

export function InteractionPanel({ text, supportLanguage }: { text: UiText; supportLanguage: SupportLanguage }) {
  const zh = supportLanguage === "zh-CN";
  const [mode, setMode] = useState<InteractionMode>("speaking_interview");
  const [exam, setExam] = useState<ExamId>("ielts");
  const [taskType, setTaskType] = useState<TaskType>("ielts_speaking_part1");
  const [topic, setTopic] = useState("");
  const [session, setSession] = useState<InteractionSession | null>(null);
  const [message, setMessage] = useState("");
  const [inputMode, setInputMode] = useState<"typed" | "speech_transcript">("typed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onTranscript = useCallback((value: string) => {
    setMessage(value);
    setInputMode("speech_transcript");
  }, []);
  const dictation = useDictation(onTranscript);
  const speakingTasks = tasksForExam(exam).filter((task) => task.skill === "speaking" && task.id !== "toefl_speaking_listen_repeat" && task.id !== "ielts_speaking_part2");

  async function run<T>(action: () => Promise<T>, then: (value: T) => void) {
    setBusy(true);
    setError(null);
    try {
      then(await action());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  function readAloud(next: InteractionSession) {
    const last = next.turns.at(-1);
    if (next.request.mode === "speaking_interview" && last?.role === "agent") speak(last.text, exam === "ielts" ? "en-GB" : "en-US");
  }

  return (
    <section className="interact">
      <div className="setup-copy">
        <h1>{text.interactTitle}</h1>
        <p>{text.interactLead}</p>
      </div>

      {!session ? (
        <form
          className="panel setup-form"
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () =>
                api.startInteraction({
                  mode,
                  exam: mode === "speaking_interview" ? exam : null,
                  taskType: mode === "speaking_interview" ? taskType : null,
                  topic,
                  supportLanguage,
                }),
              (next) => {
                setSession(next);
                readAloud(next);
              },
            );
          }}
        >
          <div className="segmented" role="radiogroup" aria-label={text.mode}>
            {(Object.keys(interactionModeCatalog) as InteractionMode[]).map((id) => (
              <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? "active" : ""} onClick={() => setMode(id)}>
                {zh ? interactionModeCatalog[id].nameZh : interactionModeCatalog[id].name}
              </button>
            ))}
          </div>
          {mode === "speaking_interview" && (
            <div className="field-row">
              <label className="field">
                <span>{text.exam}</span>
                <select
                  value={exam}
                  onChange={(event) => {
                    const next = event.target.value as ExamId;
                    setExam(next);
                    setTaskType(next === "ielts" ? "ielts_speaking_part1" : "toefl_speaking_interview");
                  }}
                >
                  {(Object.keys(examDefinitions) as ExamId[]).map((id) => (
                    <option key={id} value={id}>
                      {zh ? examDefinitions[id].nameZh : examDefinitions[id].name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{text.speakingTask}</span>
                <select value={taskType} onChange={(event) => setTaskType(event.target.value as TaskType)}>
                  {speakingTasks.map((task) => (
                    <option key={task.id} value={task.id}>
                      {zh ? task.nameZh : task.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{text.topic}</span>
                <input value={topic} maxLength={200} onChange={(event) => setTopic(event.target.value)} />
              </label>
            </div>
          )}
          {error && <p className="error">{error}</p>}
          <button className="primary" disabled={busy}>
            {text.start}
          </button>
        </form>
      ) : (
        <div className="panel chat">
          <ol className="turns">
            {session.turns.map((turn, index) => (
              <li key={index} className={turn.role}>
                <span className="speaker">{turn.role === "agent" ? text.agent : text.you}</span>
                <p>{turn.text}</p>
                {turn.coaching && (
                  <p className="coaching">
                    <span>{text.coaching}</span>
                    {turn.coaching}
                  </p>
                )}
              </li>
            ))}
          </ol>
          {session.status === "completed" ? (
            <div className="result-row">
              <span className="muted">{text.sessionEnded}</span>
              <button className="secondary" onClick={() => setSession(null)}>
                {text.newSet}
              </button>
            </div>
          ) : (
            <form
              className="composer"
              onSubmit={(event) => {
                event.preventDefault();
                const sent = message.trim();
                if (!sent) return;
                void run(
                  () => api.sendTurn(session.id, sent, inputMode),
                  (next) => {
                    setSession(next);
                    setMessage("");
                    setInputMode("typed");
                    readAloud(next);
                  },
                );
              }}
            >
              <textarea value={message} placeholder={text.messagePlaceholder} onChange={(event) => setMessage(event.target.value)} />
              <div className="result-row">
                {dictation.supported && (
                  <button type="button" className="secondary" onClick={dictation.toggle}>
                    {dictation.listening ? <StopIcon /> : <MicIcon />}
                    {dictation.listening ? text.stopDictation : text.startDictation}
                  </button>
                )}
                <button className="primary" disabled={busy || message.trim().length === 0}>
                  {text.send}
                </button>
              </div>
              {error && <p className="error">{error}</p>}
            </form>
          )}
        </div>
      )}
    </section>
  );
}
