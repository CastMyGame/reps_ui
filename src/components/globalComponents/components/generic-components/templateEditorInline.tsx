import React, { useRef, useState } from "react";
import { AnswerOption, AssignmentTemplate, AssignmentTemplateCreatePayload, CorrectiveScenario, LearningObjective, TemplateQuestion } from "src/types/assignments";
import { createAssignmentTemplate, updateAssignmentTemplate } from "src/utils/api/assignmentApi";
import { assignmentError } from "src/utils/api/assignmentLifecycle";

export type CatalogEntry = { infractionName: string; infractionLevel: string };
type Format = "guided" | "copy" | "review";
const fixed = () => crypto.randomUUID();
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));
const choices = (count: number): AnswerOption[] => Array.from({ length: count }, () => ({id: fixed(), label: "", correct: false}));
const question = (kind: TemplateQuestion["type"] = "READING_MC"): TemplateQuestion => ({
  id: fixed(), order: 0, type: kind, required: true, prompt: "", title: "", passageBody: "", passageReferences: [],
  options: kind === "EXPLORATORY_OPEN" ? null : choices(kind === "READING_MC" ? 4 : 3),
  selectionMode: "SINGLE", gradingMode: "ALL_CORRECT", retry: { enabled: false, mode: "TEXT", textToCopy: "", requiredAccuracyPercent: 80 },
  minLength: null, maxLength: null, graded: null,
});
const scenario = (): CorrectiveScenario => ({id: fixed(), prompt: "", explanation: "", options: choices(4)});

function objective(): LearningObjective {
  const remedy = scenario();
  return {id: fixed(), title: "", primaryVariants: [{...question(), retry: null, correctiveScenarioIds: [remedy.id]}], correctiveScenarios: [remedy]};
}

function bankFromLegacy(questions: TemplateQuestion[]): LearningObjective[] {
  return questions.map((primary, index) => {
    const corrective = {...(primary.correctiveScenario || scenario()), id: primary.correctiveScenario?.id || fixed()};
    const { correctiveScenario, ...rest } = primary;
    return {id: fixed(), title: primary.title || `Objective ${index + 1}`,
      primaryVariants: [{...rest, correctiveScenarioIds: [corrective.id]}], correctiveScenarios: [corrective]};
  });
}

function formatFor(template?: AssignmentTemplate): Format {
  if (!template || template.guidedFormatVersion) return "guided";
  return template.completionPolicy === "STAFF_REVIEW" || template.questions?.some(q => q.type !== "READING_MC") ? "review" : "copy";
}

export function assignmentFormatLabel(template: AssignmentTemplate): string {
  const format = formatFor(template);
  return format === "guided" ? "Guided automated" : format === "copy" ? "Automated copy-text" : "Teacher reviewed";
}

function empty(format: Format): Pick<AssignmentTemplateCreatePayload, "questions" | "learningObjectives"> {
  if (format === "guided") return {questions: [], learningObjectives: Array.from({length: 5}, objective)};
  const item = question(format === "review" ? "EXPLORATORY_OPEN" : "READING_MC");
  if (format === "copy" && item.retry) item.retry.enabled = true;
  return {questions: [item], learningObjectives: undefined};
}

function Text({ label, value, change, multiline = false }: {label: string; value: string; change: (value: string) => void; multiline?: boolean}) {
  return <label>{label}{multiline ? <textarea rows={3} value={value} onChange={event => change(event.target.value)} />
    : <input value={value} onChange={event => change(event.target.value)} />}</label>;
}

function Options({values, change, graded, fixedCount, name, allowMultiple = false}: {
  values: AnswerOption[]; change: (options: AnswerOption[]) => void; graded: boolean; fixedCount: boolean; name: string; allowMultiple?: boolean;
}) {
  return <fieldset><legend>Answer choices</legend>{values.map((option, index) => <div className="teacher-choice-row" key={option.id}>
    <Text label={`Choice ${index + 1}`} value={option.label} change={label => change(values.map(item => item.id === option.id ? {...item, label} : item))} />
    {graded && <label className="teacher-toggle"><input type={allowMultiple ? "checkbox" : "radio"} name={name} checked={option.correct}
      onChange={event => change(values.map(item => ({...item, correct: allowMultiple ? (item.id === option.id ? event.target.checked : item.correct) : item.id === option.id})))} /> Correct choice {index + 1}</label>}
    {!fixedCount && values.length > 2 && <button type="button" onClick={() => change(values.filter(item => item.id !== option.id))}>Remove choice {index + 1}</button>}
  </div>)}{!fixedCount && <button type="button" onClick={() => change([...values, ...choices(1)])}>Add choice</button>}</fieldset>;
}

function ordering<T,>(items: T[], index: number, offset: number) {
  const result = [...items];
  [result[index], result[index + offset]] = [result[index + offset], result[index]];
  return result;
}

function Move({index, length, name, move, remove}: {index: number; length: number; name: string; move: (offset: number) => void; remove?: () => void}) {
  return <div className="teacher-template-actions">
    <button type="button" disabled={index === 0} onClick={() => move(-1)}>Move {name} up</button>
    <button type="button" disabled={index + 1 === length} onClick={() => move(1)}>Move {name} down</button>
    {remove && <button type="button" onClick={remove}>Remove {name}</button>}
  </div>;
}

export function TemplatePreview({template}: {template: AssignmentTemplateCreatePayload}) {
  const [index, setIndex] = useState(0);
  const [variantId, setVariantId] = useState("");
  const bank = template.learningObjectives || [];
  const questions = bank.length ? bank.map(item => item.primaryVariants[0]) : template.questions || [];
  const current = Math.max(0, Math.min(index, questions.length - 1));
  const variants = bank[current]?.primaryVariants || [];
  const item = variants.find(variant => variant.id === variantId) || questions[current];
  const corrective = bank[current]?.correctiveScenarios.find(value => item?.correctiveScenarioIds?.includes(value.id)) || item?.correctiveScenario;
  return <div className="teacher-template-preview" aria-label="Student preview">
    <h3>Student preview · {template.name || "Untitled assignment"}</h3>
    <p>{template.infractionName} · Level {template.level} · {template.guidedFormatVersion
      ? `Pass at ${template.passingPercent ?? 80}% · ${template.explanationSeconds ?? 60}-second explanation · automatic closure`
      : template.completionPolicy === "STAFF_REVIEW" || questions.some(q => q.type !== "READING_MC")
        ? "Teacher review after submission" : "Automatic closure after correct answers or valid copy-text"}</p>
    {item && <><p>Question {current + 1} of {questions.length}</p>
      {variants.length > 1 && <label>Preview variant<select value={item.id} onChange={event => setVariantId(event.target.value)}>
        {variants.map((variant, index) => <option key={variant.id} value={variant.id}>Variant {index + 1}</option>)}
      </select></label>}
      {item.passageBody && <p>{item.passageBody}</p>}<h4>{item.prompt}</h4>
      {item.options?.length ? <fieldset><legend>Student choices</legend>{item.options.map(option => <label className="teacher-toggle" key={option.id}><input type="radio" name={`preview-${item.id}`} /> {option.label}</label>)}</fieldset>
        : <label>Student response<textarea rows={3} /></label>}
      {corrective && <details><summary>Preview the corrective scenario and explanation</summary><p>{corrective.prompt}</p><ul>{corrective.options.map(option => <li key={option.id}>{option.label}</li>)}</ul><p>{corrective.explanation}</p></details>}
      {item.retry?.enabled && <details><summary>Preview the corrective copy-text</summary><p>{item.retry.textToCopy}</p></details>}
      <div className="teacher-template-actions"><button type="button" disabled={!current} onClick={() => setIndex(current - 1)}>Previous question</button>
        <button type="button" disabled={current + 1 >= questions.length} onClick={() => setIndex(current + 1)}>Next question</button></div></>}
  </div>;
}

export function TemplateEditorInline({source, copy, catalog, onCancel, onSaved}: {
  source?: AssignmentTemplate; copy?: boolean; catalog: CatalogEntry[]; onCancel: () => void; onSaved: (saved: AssignmentTemplate) => void;
}) {
  const [format, setFormat] = useState<Format>(formatFor(source));
  const legacyGuided = format === "guided" && source?.guidedFormatVersion === 1;
  const [draft, setDraft] = useState<AssignmentTemplateCreatePayload>(() => ({
    name: source ? `${source.name}${copy ? " (copy)" : ""}` : "", infractionName: source?.infractionName || "", level: source?.level || 1,
    createdBySystem: false, createdByUserId: "", schoolId: null, scope: "TEACHER_DEFAULT", visibility: source && !copy ? source.visibility : "PRIVATE", active: true,
    ...(source ? {questions: clone(source.questions || []), learningObjectives: source.guidedFormatVersion === 1
      ? bankFromLegacy(source.questions || []) : clone(source.learningObjectives || [])} : empty("guided")),
    explanationSeconds: source?.explanationSeconds ?? 60, passingPercent: source?.passingPercent ?? 80,
    randomizeGuidedAnswers: source?.randomizeGuidedAnswers ?? true,
  }));
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const mutate = (change: (next: AssignmentTemplateCreatePayload) => void) => setDraft(previous => { const next = clone(previous); change(next); return next; });
  const excluded = ["Academic Concern", "Behavioral Concern", "Positive Behavior Shout Out!", "Failure to Complete Work", "Teacher Guidance Referral", "Student Guidance Referral"];
  const eligible = catalog.filter(item => [1, 2, 3].includes(Number(item.infractionLevel)) && !excluded.includes(item.infractionName));
  const names = Array.from(new Set(eligible.map(item => item.infractionName))).sort();
  const levels = Array.from(new Set(eligible.filter(item => item.infractionName === draft.infractionName).map(item => Number(item.infractionLevel)))).sort();

  function payload(): AssignmentTemplateCreatePayload {
    const guidedVersion = format === "guided" ? legacyGuided ? 1 : 2 : undefined;
    const bank = draft.learningObjectives || [];
    return {...draft, name: draft.name.trim(), guidedFormatVersion: guidedVersion,
      guidedQuestionCount: guidedVersion === 2 ? bank.length : undefined,
      learningObjectives: guidedVersion === 2 ? bank : undefined,
      questions: guidedVersion === 2 ? [] : legacyGuided ? bank.map(item => ({...item.primaryVariants[0],
        correctiveScenario: item.correctiveScenarios[0], correctiveScenarioIds: undefined})) : draft.questions,
      passingPercent: guidedVersion ? draft.passingPercent : undefined, explanationSeconds: guidedVersion ? draft.explanationSeconds : undefined,
      randomizeGuidedAnswers: guidedVersion ? draft.randomizeGuidedAnswers : undefined,
      completionPolicy: format === "review" ? "STAFF_REVIEW" : "AUTOMATIC"};
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    setError("");
    if (!draft.name.trim() || !levels.includes(draft.level)) { setError("Enter a name and select an eligible infraction and level."); return; }
    const completeOptions = (options: AnswerOption[] | null, graded: boolean) => !!options && options.length >= 2 &&
      options.every(option => option.label.trim()) && (!graded || options.some(option => option.correct));
    const bank = draft.learningObjectives || [];
    if (format === "guided" && (!bank.length || bank.some(item => !item.title.trim() || !item.primaryVariants.length ||
      item.primaryVariants.some(q => !q.prompt.trim() || !q.passageBody.trim() || !q.correctiveScenarioIds?.length || !completeOptions(q.options, true)) ||
      item.correctiveScenarios.some(item => !item.prompt.trim() || !item.explanation.trim() || !completeOptions(item.options, true))))) {
      setError("Complete every objective, reading, question, correct choice, and linked corrective scenario and explanation."); return;
    }
    if (format !== "guided" && (!draft.questions.length || draft.questions.some(q => !q.prompt.trim() ||
      (q.type !== "EXPLORATORY_OPEN" && !completeOptions(q.options, q.type === "READING_MC")) ||
      (q.retry?.enabled && !q.retry.textToCopy.trim())))) {
      setError("Complete the questions, choices, and any enabled copy-text exercises."); return;
    }
    lock.current = true; setBusy(true);
    try { onSaved(await (source && !copy ? updateAssignmentTemplate(source.id, payload()) : createAssignmentTemplate(payload()))); }
    catch (error) { setError(assignmentError(error)); }
    finally { lock.current = false; setBusy(false); }
  }

  return <form className="teacher-template-editor" onSubmit={save}>
    <h3>{source && !copy ? "Edit assignment" : copy ? "Customize a copy" : "Create assignment"}</h3>
    {error && <p role="alert">{error}</p>}
    <Text label="Assignment name" value={draft.name} change={value => mutate(next => {next.name = value;})} />
    <div className="teacher-template-settings">
      <label>Infraction<select aria-label="Infraction" disabled={!!source && !copy} value={draft.infractionName} onChange={event => { const name = event.target.value; mutate(next => { next.infractionName = name; next.level = Number(eligible.find(item => item.infractionName === name)?.infractionLevel) || 1; }); }}>
        <option value="">Select an infraction</option>{names.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <label>Discipline level<select aria-label="Discipline level" disabled={!!source && !copy} value={draft.level} onChange={event => mutate(next => {next.level = Number(event.target.value);})}>
        {levels.map(level => <option key={level} value={level}>{level}</option>)}
      </select></label>
      <label>Assignment format<select aria-label="Assignment format" value={format} disabled={!!source && !copy} onChange={event => {
        const value = event.target.value as Format; setFormat(value); mutate(next => Object.assign(next, empty(value)));
      }}><option value="guided">Guided automated</option><option value="copy">Automated copy-text</option><option value="review">Teacher reviewed</option></select></label>
    </div>
    {format === "guided" ? <>
      <div className="teacher-template-settings">
        <label>Passing score (%)<input type="number" required min={1} max={100} value={draft.passingPercent ?? 80} onChange={event => mutate(next => { next.passingPercent = Number(event.target.value); })} /></label>
        <label>Explanation duration (seconds)<input type="number" required min={1} max={600} value={draft.explanationSeconds ?? 60} onChange={event => mutate(next => { next.explanationSeconds = Number(event.target.value); })} /></label>
        <label className="teacher-toggle"><input type="checkbox" checked={draft.randomizeGuidedAnswers !== false} onChange={event => mutate(next => { next.randomizeGuidedAnswers = event.target.checked; })} /> Randomize answer positions</label>
      </div>
      <p>{legacyGuided ? "This guided format requires five primary questions." : "Include 1–20 learning objectives. The student receives one primary question per objective."}
        {" Each objective needs a linked corrective scenario."}</p>
      {(draft.learningObjectives || []).map((item, index, all) => {
        const edit = (change: (objective: LearningObjective) => void) => mutate(next => change(next.learningObjectives![index]));
        return <details className="teacher-question-block" key={item.id} open={index === 0 || undefined}><summary>Objective {index + 1}{item.title && ` · ${item.title}`}</summary>
          <Text label="Learning objective" value={item.title} change={value => edit(d => {d.title = value;})} />
          <Move index={index} length={all.length} name="objective" move={offset => mutate(next => {next.learningObjectives = ordering(next.learningObjectives!, index, offset);})}
            remove={!legacyGuided && all.length > 1 ? () => mutate(next => {next.learningObjectives = next.learningObjectives!.filter(d => d.id !== item.id);}) : undefined} />
          {item.primaryVariants.map((q, variant) => {
            const update = (change: (q: TemplateQuestion) => void) => edit(next => change(next.primaryVariants[variant]));
            return <fieldset className="teacher-question-block" key={q.id}><legend>Primary variant {variant + 1}</legend>
              <Text label="Reading material" value={q.passageBody || ""} multiline change={value => update(d => {d.passageBody = value;})} />
              <Text label="Primary question" value={q.prompt} change={value => update(d => {d.prompt = value;})} />
              <Options values={q.options || []} graded fixedCount name={q.id} change={options => update(d => {d.options = options;})} />
              {!legacyGuided && <fieldset><legend>Linked corrective scenarios</legend>{item.correctiveScenarios.map((scenario, id) => <label key={scenario.id} className="teacher-toggle">
                <input type="checkbox" checked={q.correctiveScenarioIds?.includes(scenario.id) || false} onChange={event => update(d => {
                  d.correctiveScenarioIds = event.target.checked ? [...(d.correctiveScenarioIds || []), scenario.id] : d.correctiveScenarioIds?.filter(id => id !== scenario.id);
                })} /> Scenario {id + 1}</label>)}</fieldset>}
              {item.primaryVariants.length > 1 && <button type="button" onClick={() => edit(d => {d.primaryVariants = d.primaryVariants.filter(p => p.id !== q.id);})}>Remove variant</button>}
            </fieldset>;
          })}
          {!legacyGuided && <button type="button" onClick={() => edit(d => {d.primaryVariants.push({...question(), retry: null, correctiveScenarioIds: [d.correctiveScenarios[0].id]});})}>Add alternate primary</button>}
          {item.correctiveScenarios.map((q, remedy) => {
            const update = (change: (q: CorrectiveScenario) => void) => edit(next => change(next.correctiveScenarios[remedy]));
            return <fieldset className="teacher-question-block" key={q.id}><legend>Corrective scenario {remedy + 1}</legend>
              <Text label="Corrective question" value={q.prompt} change={value => update(d => {d.prompt = value;})} />
              <Options values={q.options} graded fixedCount name={q.id} change={options => update(d => {d.options = options;})} />
              <Text label="Correct answer explanation" value={q.explanation} multiline change={value => update(d => {d.explanation = value;})} />
              {item.correctiveScenarios.length > 1 && <button type="button" onClick={() => edit(d => {
                d.correctiveScenarios = d.correctiveScenarios.filter(s => s.id !== q.id);
                d.primaryVariants.forEach(p => {p.correctiveScenarioIds = p.correctiveScenarioIds?.filter(id => id !== q.id);});
              })}>Remove scenario</button>}
            </fieldset>;
          })}
          {!legacyGuided && <button type="button" onClick={() => edit(d => {d.correctiveScenarios.push(scenario());})}>Add corrective scenario</button>}
        </details>;
      })}
      {!legacyGuided && (draft.learningObjectives?.length || 0) < 20 && <button type="button" onClick={() => mutate(next => {next.learningObjectives!.push(objective());})}>Add objective</button>}
    </> : <>
      <p>Include at least one question. {format === "copy" ? "The referral closes after all required reading questions are correct or their copy-text requirement is met." : "Submitted responses wait for teacher review."}</p>
      {draft.questions.map((q, index, all) => {
        const update = (change: (q: TemplateQuestion) => void) => mutate(next => change(next.questions[index]));
        return <fieldset className="teacher-question-block" key={q.id}><legend>Question {index + 1}</legend>
          <Text label="Question text" value={q.prompt} change={value => update(d => {d.prompt = value;})} />
          {q.type === "READING_MC" && <Text label="Reading material" value={q.passageBody || ""} multiline change={value => update(d => {d.passageBody = value;})} />}
          {q.type !== "EXPLORATORY_OPEN" && <Options values={q.options || []} graded={q.type === "READING_MC"} fixedCount={false}
            allowMultiple={q.selectionMode === "MULTIPLE"} name={q.id} change={options => update(d => {d.options = options;})} />}
          {q.type === "READING_MC" && <>
            <label className="teacher-toggle"><input type="checkbox" checked={q.retry?.enabled || false} onChange={event => update(d => {
              d.retry = {...(d.retry || {mode: "TEXT", textToCopy: "", requiredAccuracyPercent: 80}), enabled: event.target.checked};
            })} /> Require copy-text after an incorrect answer</label>
            {q.retry?.enabled && <Text label="Passage to copy" value={q.retry.textToCopy} multiline change={value => update(d => {if (d.retry) d.retry.textToCopy = value;})} />}
          </>}
          <Move index={index} length={all.length} name="question" move={offset => mutate(next => {next.questions = ordering(next.questions, index, offset);})}
            remove={all.length > 1 ? () => mutate(next => {next.questions = next.questions.filter(item => item.id !== q.id);}) : undefined} />
        </fieldset>;
      })}
      <button type="button" onClick={() => mutate(next => {const q = question(format === "copy" ? "READING_MC" : "EXPLORATORY_OPEN"); if (q.retry) q.retry.enabled = format === "copy"; next.questions.push(q);})}>Add question</button>
      {format === "review" && <button type="button" onClick={() => mutate(next => {next.questions.push(question("EXPLORATORY_RADIO"));})}>Add exploratory choices</button>}
    </>}
    <div className="teacher-template-actions"><button type="button" onClick={() => setPreview(!preview)}>{preview ? "Hide preview" : "Preview assignment"}</button>
      <button type="submit" disabled={busy}>{busy ? "Saving…" : "Save assignment"}</button><button type="button" disabled={busy} onClick={onCancel}>Cancel</button></div>
    {preview && <TemplatePreview template={payload()} />}
  </form>;
}
