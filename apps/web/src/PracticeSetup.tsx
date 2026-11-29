import type { Accent, ExamId, PracticeSetRequestInput, SupportLanguage, TaskType } from "@growfun/domain";
import { criterionCatalog, examDefinitions, tasksForExam } from "@growfun/domain";
import { useState } from "react";
import type { UiText } from "./i18n";
import { ScoreReport } from "./ScoreReport";

const accents: Accent[] = ["en-US", "en-GB", "en-AU", "en-CA"];

// Illustrative IELTS Writing Task 2 estimate shown before the first set, so learners see what feedback looks like.
const sampleBands = [
  ["ielts_task_response", 6],
  ["ielts_coherence_cohesion", 6.5],
  ["ielts_lexical_resource", 6],
  ["ielts_grammatical_range_accuracy", 5.5],
] as const;

function targetOptions(exam: ExamId) {
  const { min, max, step } = examDefinitions[exam].scale;
  const start = exam === "ielts" ? 5 : 3;
  const values: number[] = [];
  for (let value = Math.max(min, start); value <= max; value += step) values.push(value);
  return values;
}

export function PracticeSetup(props: {
  text: UiText;
  supportLanguage: SupportLanguage;
  busy: boolean;
  error: string | null;
  onGenerate: (request: PracticeSetRequestInput) => void;
}) {
  const { text, supportLanguage } = props;
  const [exam, setExam] = useState<ExamId>("ielts");
  const [taskTypes, setTaskTypes] = useState<TaskType[]>(["ielts_reading_passage", "ielts_writing_task2"]);
  const [focus, setFocus] = useState(supportLanguage === "zh-CN" ? "教育与科技类话题" : "education and technology topics");
  const [targetScore, setTargetScore] = useState<number | null>(6.5);
  const [minutes, setMinutes] = useState(45);
  const [accent, setAccent] = useState<Accent>("en-GB");

  function switchExam(next: ExamId) {
    setExam(next);
    const defaults = tasksForExam(next).slice(0, 2).map(({ id }) => id);
    setTaskTypes(defaults);
    setTargetScore(next === "ielts" ? 6.5 : 4.5);
    setAccent(next === "ielts" ? "en-GB" : "en-US");
  }

  function toggleTask(taskType: TaskType) {
    setTaskTypes((current) =>
      current.includes(taskType) ? current.filter((value) => value !== taskType) : current.length >= 4 ? current : [...current, taskType],
    );
  }

  const zh = supportLanguage === "zh-CN";
  const skills = ["reading", "listening", "writing", "speaking"] as const;

  return (
    <section className="setup">
      <div className="setup-copy">
        <h1>{text.setupTitle}</h1>
        <p>{text.setupLead}</p>
        <ScoreReport
          text={text}
          caption={text.sampleCaption}
          scale={examDefinitions.ielts.scale}
          overall={6}
          rows={sampleBands.map(([id, band]) => ({ id, name: zh ? criterionCatalog[id].nameZh : criterionCatalog[id].name, band }))}
          target={exam === "ielts" ? targetScore : 6.5}
        />
        <p className="muted">{text.sampleNote}</p>
      </div>
      <form
        className="panel setup-form"
        onSubmit={(event) => {
          event.preventDefault();
          props.onGenerate({ exam, taskTypes, focus, targetScore, minutesAvailable: minutes, accent, supportLanguage });
        }}
      >
        <div className="segmented" role="radiogroup" aria-label={text.exam}>
          {(Object.keys(examDefinitions) as ExamId[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={exam === id} className={exam === id ? "active" : ""} onClick={() => switchExam(id)}>
              {zh ? examDefinitions[id].nameZh : examDefinitions[id].name}
              <small>{examDefinitions[id].scale.label}</small>
            </button>
          ))}
        </div>

        <fieldset>
          <legend>{text.taskTypes}</legend>
          {skills.map((skill) => {
            const tasks = tasksForExam(exam).filter((task) => task.skill === skill);
            if (tasks.length === 0) return null;
            return (
              <div className="chip-group" key={skill}>
                <span className="chip-label">{text.skills[skill]}</span>
                {tasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    aria-pressed={taskTypes.includes(task.id)}
                    className={`chip ${taskTypes.includes(task.id) ? "selected" : ""}`}
                    onClick={() => toggleTask(task.id)}
                  >
                    <span className="bubble" aria-hidden="true" />
                    {zh ? task.nameZh : task.name}
                  </button>
                ))}
              </div>
            );
          })}
        </fieldset>

        <label className="field">
          <span>{text.focus}</span>
          <textarea value={focus} maxLength={500} placeholder={text.focusPlaceholder} onChange={(event) => setFocus(event.target.value)} />
        </label>

        <div className="field-row">
          <label className="field">
            <span>{text.targetScore}</span>
            <select value={targetScore ?? ""} onChange={(event) => setTargetScore(event.target.value === "" ? null : Number(event.target.value))}>
              <option value="">{text.noTarget}</option>
              {targetOptions(exam).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{text.minutes}</span>
            <select value={minutes} onChange={(event) => setMinutes(Number(event.target.value))}>
              {[10, 20, 30, 45, 60, 90].map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>{text.accent}</span>
            <select value={accent} onChange={(event) => setAccent(event.target.value as Accent)}>
              {accents.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
        </div>

        {props.error && <p className="error">{props.error}</p>}
        <button className="primary" type="submit" disabled={props.busy || taskTypes.length === 0 || focus.trim().length < 2}>
          {props.busy ? text.generating : text.generate}
        </button>
      </form>
    </section>
  );
}
