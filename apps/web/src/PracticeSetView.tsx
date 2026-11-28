import type { LearnerPracticeItem, LearnerPracticeSet, ObjectiveResult, ResponseAssessment } from "@growfun/domain";
import { criterionCatalog, taskCatalog } from "@growfun/domain";
import { useCallback, useState } from "react";
import { api } from "./api";
import type { UiText } from "./i18n";
import { speak, stopSpeaking, useDictation } from "./speech";

type Props = { set: LearnerPracticeSet; text: UiText; onReset: () => void };

export function PracticeSetView({ set, text, onReset }: Props) {
  const zh = set.request.supportLanguage === "zh-CN";
  return (
    <section className="set">
      <header className="set-header">
        <div>
          <span className="eyebrow">{set.request.exam.toUpperCase()} · {set.request.minutesAvailable} {text.minutesShort}</span>
          <h1>{set.title}</h1>
          <p>{set.summary}</p>
        </div>
        <button className="secondary" onClick={onReset}>
          {text.newSet}
        </button>
      </header>

      <div className="set-meta">
        <div className="panel">
          <h3>{text.objectives}</h3>
          <ul>{set.studyObjectives.map((objective) => <li key={objective}>{objective}</li>)}</ul>
          <h3>{text.studyTip}</h3>
          <p>{set.studyTip}</p>
        </div>
        <details className="panel">
          <summary>
            {text.evidence} · {text.workflow}
          </summary>
          <ul className="evidence">
            {set.evidence.map((item) => (
              <li key={item.knowledgeId}>
                {item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noreferrer">{item.title}</a> : <strong>{item.title}</strong>}
                <small>
                  {item.sourceTitle}
                  {item.reviewStatus === "pending_expert_review" ? ` · ${text.pendingReview}` : ""}
                </small>
              </li>
            ))}
          </ul>
          <ol className="workflow">
            {set.orchestration.events.map((event, index) => (
              <li key={index}>
                <code>{event.state}</code> {event.detail}
              </li>
            ))}
          </ol>
        </details>
      </div>

      {set.items.map((item, index) => (
        <ItemCard key={item.id} index={index} set={set} item={item} text={text} zh={zh} />
      ))}
    </section>
  );
}

function ItemCard({ set, item, index, text, zh }: { set: LearnerPracticeSet; item: LearnerPracticeItem; index: number; text: UiText; zh: boolean }) {
  const task = taskCatalog[item.taskType];
  const [transcriptVisible, setTranscriptVisible] = useState(task.stimulusMode !== "listen");
  const [playing, setPlaying] = useState(false);

  return (
    <article className="panel item">
      <header>
        <span className="badge">{index + 1}</span>
        <div>
          <span className="eyebrow">
            {zh ? task.nameZh : task.name} · {item.durationMinutes} {text.minutesShort}
          </span>
          <h2>{item.title}</h2>
        </div>
      </header>
      <p className="instructions">{item.instructions}</p>

      {task.stimulusMode === "listen" && item.stimulus && (
        <div className="audio-row">
          <button
            className="secondary"
            onClick={() => {
              if (playing) {
                stopSpeaking();
                setPlaying(false);
              } else {
                setPlaying(true);
                speak(item.stimulus, set.request.accent, () => setPlaying(false));
              }
            }}
          >
            {playing ? text.stop : text.play}
          </button>
          <button className="link" onClick={() => setTranscriptVisible((value) => !value)}>
            {transcriptVisible ? text.hideTranscript : text.showTranscript}
          </button>
        </div>
      )}
      {item.stimulus && transcriptVisible && <pre className="stimulus">{item.stimulus}</pre>}

      {task.responseMode === "objective" ? (
        <ObjectiveItem set={set} item={item} text={text} onGraded={() => setTranscriptVisible(true)} />
      ) : (
        <OpenItem set={set} item={item} text={text} />
      )}

      {item.glossary.length > 0 && (
        <details className="glossary">
          <summary>{text.glossary}</summary>
          <dl>
            {item.glossary.map((entry) => (
              <div key={entry.term}>
                <dt>{entry.term}</dt>
                <dd>{entry.explanation}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </article>
  );
}

function ObjectiveItem({ set, item, text, onGraded }: { set: LearnerPracticeSet; item: LearnerPracticeItem; text: UiText; onGraded: () => void }) {
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [ordering, setOrdering] = useState<Record<string, number[]>>({});
  const [result, setResult] = useState<ObjectiveResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const responseFor = (question: LearnerPracticeItem["questions"][number]) =>
    question.kind === "ordering" && question.fragments ? (ordering[question.id] ?? []).map((position) => question.fragments![position]).join(" ") : (answers[question.id] ?? "");

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.checkObjective(set.id, item.id, item.questions.map((question) => ({ questionId: question.id, response: responseFor(question) }))));
      onGraded();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="questions">
      {item.questions.map((question, index) => {
        const graded = result?.results.find(({ questionId }) => questionId === question.id);
        return (
          <div key={question.id} className={`question ${graded ? (graded.isCorrect ? "correct" : "wrong") : ""}`}>
            <p className="prompt">
              {index + 1}. {question.prompt}
            </p>
            {question.kind === "choice" && question.choices && (
              <div className="choices">
                {question.choices.map((choice) => (
                  <label key={choice} className={answers[question.id] === choice ? "picked" : ""}>
                    <input
                      type="radio"
                      name={`${item.id}-${question.id}`}
                      disabled={result !== null}
                      checked={answers[question.id] === choice}
                      onChange={() => setAnswers((current) => ({ ...current, [question.id]: choice }))}
                    />
                    {choice}
                  </label>
                ))}
              </div>
            )}
            {question.kind === "ordering" && question.fragments && (
              <div className="ordering">
                <p className="hint">{text.orderingHint}</p>
                <div className="built">
                  {(ordering[question.id] ?? []).map((position) => (
                    <button
                      key={position}
                      className="fragment chosen"
                      disabled={result !== null}
                      onClick={() => setOrdering((current) => ({ ...current, [question.id]: (current[question.id] ?? []).filter((value) => value !== position) }))}
                    >
                      {question.fragments[position]}
                    </button>
                  ))}
                </div>
                <div className="pool">
                  {question.fragments.map((fragment, position) =>
                    (ordering[question.id] ?? []).includes(position) ? null : (
                      <button
                        key={position}
                        className="fragment"
                        disabled={result !== null}
                        onClick={() => setOrdering((current) => ({ ...current, [question.id]: [...(current[question.id] ?? []), position] }))}
                      >
                        {fragment}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
            {question.kind === "short_answer" && (
              <input
                className="short-answer"
                disabled={result !== null}
                value={answers[question.id] ?? ""}
                onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: event.target.value }))}
              />
            )}
            {graded && (
              <div className="explanation">
                {!graded.isCorrect && (
                  <p>
                    <strong>{text.correctAnswer}:</strong> {graded.correctAnswer}
                  </p>
                )}
                <p>{graded.explanation}</p>
              </div>
            )}
          </div>
        );
      })}
      {error && <p className="error">{error}</p>}
      {result ? (
        <div className="result-row">
          <strong>{text.score(result.correct, result.total)}</strong>
          <button
            className="link"
            onClick={() => {
              setResult(null);
              setAnswers({});
              setOrdering({});
            }}
          >
            {text.reset}
          </button>
        </div>
      ) : (
        <button className="primary" disabled={busy} onClick={submit}>
          {busy ? text.checking : text.check}
        </button>
      )}
    </div>
  );
}

function OpenItem({ set, item, text }: { set: LearnerPracticeSet; item: LearnerPracticeItem; text: UiText }) {
  const task = taskCatalog[item.taskType];
  const spoken = task.responseMode === "spoken";
  const [response, setResponse] = useState("");
  const [source, setSource] = useState<"typed" | "speech_transcript">(spoken ? "speech_transcript" : "typed");
  const [assessment, setAssessment] = useState<ResponseAssessment | null>(null);
  const [sample, setSample] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const onTranscript = useCallback((value: string) => {
    setResponse(value);
    setSource("speech_transcript");
  }, []);
  const dictation = useDictation(onTranscript);
  const words = response.match(/[\p{L}\p{N}']+/gu)?.length ?? 0;

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const result = await api.assessResponse(set.id, item.id, response, source);
      setAssessment(result.assessment);
      setSample(result.sampleResponse);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="open-task">
      {item.openTask && <p className="prompt">{item.openTask.prompt}</p>}
      <div className="task-limits">
        {item.openTask?.preparationSeconds ? <span>{text.preparation(item.openTask.preparationSeconds)}</span> : null}
        {task.wordRange && <span>{text.wordTarget(task.wordRange.min, task.wordRange.max)}</span>}
        {task.responseSeconds && <span>{text.speakTarget(task.responseSeconds)}</span>}
      </div>
      {item.openTask && item.openTask.usefulLanguage.length > 0 && (
        <details>
          <summary>{text.usefulLanguage}</summary>
          <ul className="useful">{item.openTask.usefulLanguage.map((phrase) => <li key={phrase}>{phrase}</li>)}</ul>
        </details>
      )}
      <textarea
        className={spoken ? "transcript" : "essay"}
        value={response}
        placeholder={spoken ? text.transcriptPlaceholder : text.responsePlaceholder}
        onChange={(event) => {
          setResponse(event.target.value);
          if (!spoken) setSource("typed");
        }}
      />
      <div className="result-row">
        <span className="muted">{text.words(words)}</span>
        {spoken &&
          (dictation.supported ? (
            <button className="secondary" onClick={dictation.toggle}>
              {dictation.listening ? text.stopDictation : text.startDictation}
            </button>
          ) : (
            <span className="muted">{text.dictationUnsupported}</span>
          ))}
        <button className="primary" disabled={busy || words === 0} onClick={submit}>
          {busy ? text.assessing : text.submitResponse}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {assessment && <AssessmentCard assessment={assessment} sample={sample} text={text} zh={set.request.supportLanguage === "zh-CN"} />}
    </div>
  );
}

function AssessmentCard({ assessment, sample, text, zh }: { assessment: ResponseAssessment; sample: string | null; text: UiText; zh: boolean }) {
  const [feedbackSent, setFeedbackSent] = useState(false);
  return (
    <div className="assessment">
      <div className="band-row">
        <div className="band">
          <small>{text.estimatedBand}</small>
          <strong>{assessment.estimatedBand ?? "—"}</strong>
          <small>{assessment.scale.label}</small>
        </div>
        <div>
          {assessment.status === "needs_retry" && <p className="warn">{text.statusNeedsRetry}</p>}
          {assessment.status === "needs_review" && <p className="warn">{text.statusNeedsReview}</p>}
          <p>{assessment.summary}</p>
          <p className="muted">
            {text.coverage(assessment.coverage)} · {text.confidence(assessment.confidence)}
          </p>
        </div>
      </div>
      <div className="criteria">
        {assessment.criteria.map((criterion) => {
          const definition = criterionCatalog[criterion.criterionId];
          return (
            <div key={criterion.criterionId} className={`criterion ${criterion.status}`}>
              <header>
                <span>{zh ? definition.nameZh : definition.name}</span>
                <strong>{criterion.status === "estimated" ? criterion.band : text.notAssessed}</strong>
              </header>
              <p>{criterion.feedback}</p>
              {criterion.evidence.length > 0 && (
                <blockquote>{criterion.evidence.map((quote) => <span key={quote}>“{quote}”</span>)}</blockquote>
              )}
              {criterion.improvements.length > 0 && <ul>{criterion.improvements.map((tip) => <li key={tip}>{tip}</li>)}</ul>}
            </div>
          );
        })}
      </div>
      {assessment.corrections.length > 0 && (
        <div>
          <h4>{text.corrections}</h4>
          <ul className="corrections">
            {assessment.corrections.map((correction, index) => (
              <li key={index}>
                <del>{correction.original}</del> → <ins>{correction.suggestion}</ins>
                <small>{correction.explanation}</small>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>
        <strong>{text.nextStep}:</strong> {assessment.nextStep}
      </p>
      {sample && (
        <details>
          <summary>{text.sampleResponse}</summary>
          <pre className="stimulus">{sample}</pre>
        </details>
      )}
      <p className="disclaimer">{assessment.disclaimer}</p>
      <div className="result-row">
        {feedbackSent ? (
          <span className="muted">{text.thanks}</span>
        ) : (
          <>
            <span className="muted">{text.helpful}</span>
            {[true, false].map((helpful) => (
              <button
                key={String(helpful)}
                className="link"
                onClick={() => {
                  setFeedbackSent(true);
                  void api.feedback(assessment.id, helpful).catch(() => undefined);
                }}
              >
                {helpful ? text.yes : text.no}
              </button>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
