import React, { useEffect, useRef, useState } from "react";
import { AssignmentView, GuidedAction, WorkCommand, assignmentError, changeAssignment, loadAssignment } from "../utils/api/assignmentLifecycle";
import "./GuidedAssignment.css";

export default function GuidedAssignment({ initial, onReturnHome }: { initial: AssignmentView; onReturnHome?: () => void }) {
  const [view, setView] = useState(initial);
  const [selection, setSelection] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(initial);
  const viewer = useRef<string>();
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const pauseRequested = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const pending = useRef<WorkCommand>();

  const update = (saved: AssignmentView) => {
    const previous = latest.current.guided;
    latest.current = saved;
    if (mounted.current) {
      setView(saved);
      if (previous?.step !== saved.guided?.step || previous?.questionId !== saved.guided?.questionId) setSelection("");
    }
  };

  const send = async (action: GuidedAction, optionId?: string) => {
    const current = latest.current;
    const guided = current.guided;
    if (!guided || inFlight.current || current.caseStatus !== "OPEN") return;
    if ((action === "pause" || action === "observe") && guided.step !== "EXPLANATION") return;
    if (action === "observe" && (document.hidden || guided.remainingMillis === 0)) return;
    if (!viewer.current) viewer.current = crypto.randomUUID();
    const prior = pending.current;
    const command = prior?.guidedAction === action && prior.version === current.work.version && prior.optionId === optionId
      ? prior : { actionId: crypto.randomUUID(), version: current.work.version, attempt: guided.attempt,
        currentQuestionId: guided.questionId, guidedStep: guided.step, guidedAction: action, optionId, viewerId: viewer.current };
    if (action === "pause") viewer.current = undefined;
    pending.current = command;
    inFlight.current = true;
    const interactive = action !== "observe" && action !== "pause";
    if (interactive && mounted.current) setSaving(true);
    try {
      update(await changeAssignment(current.caseId, "guided", command));
      pending.current = undefined;
      if (mounted.current) setError("");
    } catch (failure: any) {
      if (failure?.response?.status === 409) {
        try {
          const saved = await loadAssignment(current.caseId);
          update(saved);
          pending.current = undefined;
          if (mounted.current) {
            const advanced = saved.caseStatus !== current.caseStatus || saved.guided?.attempt !== guided.attempt
              || saved.guided?.step !== guided.step || saved.guided?.questionId !== guided.questionId;
            setError(interactive && !advanced ? "Your answer or action could not be saved. The latest question is shown. Please try again." : "");
          }
        } catch (reloadError) {
          if (mounted.current) setError(assignmentError(reloadError));
        }
      } else if (action !== "pause" && mounted.current) setError(assignmentError(failure));
    } finally {
      inFlight.current = false;
      if (interactive && mounted.current) setSaving(false);
      if (pauseRequested.current) {
        pauseRequested.current = false;
        if (action !== "pause") void send("pause");
      }
    }
  };

  const sendRef = useRef(send);
  sendRef.current = send;
  useEffect(() => {
    mounted.current = true;
    const pause = () => {
      if (inFlight.current) pauseRequested.current = true;
      else void sendRef.current("pause");
    };
    const visibility = () => {
      if (document.hidden) pause();
      else void sendRef.current("observe");
    };
    const timer = window.setInterval(() => void sendRef.current("observe"), 850);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", pause);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", pause);
      pause();
    };
  }, []);

  const guided = view.guided;
  useEffect(() => { heading.current?.focus(); }, [guided?.questionId, guided?.step, guided?.attempt]);
  if (!guided || !view.available) return <p role="alert">This guided assignment is unavailable.</p>;
  const { step, questionNumber, questionCount } = guided;
  const answering = step === "PRIMARY" || step === "CORRECTIVE";
  const finished = step === "PASSED" || step === "FAILED";
  const waiting = step === "EXPLANATION" && guided.remainingMillis > 0;
  const progress = finished ? questionCount : questionNumber - 1;
  const title = view.work.template?.name || view.work.template?.infractionName || "Restorative assignment";

  return <article className="guided-assignment" aria-label="Guided restorative assignment">
    <header className="guided-header">
      <p className="guided-level">{view.work.template?.infractionName} · Level {view.work.template?.level}</p>
      <h1>{title}</h1>
      <div className="guided-progress-label">
        <span>{finished ? `${questionCount} of ${questionCount} questions complete` : `Question ${questionNumber} of ${questionCount}`}</span>
        <span>{saving ? "Saving…" : error ? "Waiting to save" : "Progress saved"}</span>
      </div>
      <progress value={progress} max={questionCount} aria-label="Assignment progress" />
    </header>

    {error && <p className="guided-feedback" role="alert">{error}</p>}
    <div className="guided-content">
      {finished ? <>
        <h2 ref={heading} tabIndex={-1}>{step === "PASSED" ? "Assignment complete" : "Try again"}</h2>
        <p>Your score is <strong>{guided.score}%</strong>. The passing score is {guided.passingScore}%.</p>
        <p>{step === "PASSED" ? "Your referral was closed automatically." : "Your referral is still open. Start a new attempt when you are ready."}</p>
        {step === "PASSED"
          ? <button type="button" onClick={onReturnHome ?? (() => window.location.assign("/dashboard/student"))}>Return to Home</button>
          : <button type="button" disabled={saving} onClick={() => void send("retry")}>Start a new attempt</button>}
      </> : step === "EXPLANATION" ? <>
        <h2 ref={heading} tabIndex={-1}>Review the explanation</h2>
        <p><strong>Correct answer:</strong> {guided.correctAnswer}</p>
        <p className="guided-reading"><span>{guided.explanation}</span></p>
        <p>{waiting ? <>Time remaining <strong>{Math.ceil(guided.remainingMillis / 1000)} seconds</strong></> : "You can continue."}</p>
        {waiting && <p>The timer pauses when you leave this page.</p>}
        <button type="button" disabled={waiting || saving} onClick={() => void send("advance")}>Continue</button>
      </> : <>
        {step === "CORRECTIVE" && <p className="guided-feedback" role="status">That answer was incorrect. Try this corrective scenario.</p>}
        {guided.context && <p className="guided-reading"><span>{guided.context}</span></p>}
        <h2 ref={heading} tabIndex={-1} id="guided-question">{guided.prompt}</h2>
        <form onSubmit={event => { event.preventDefault(); if (selection) void send("answer", selection); }}>
          <fieldset aria-labelledby="guided-question" disabled={!answering || saving}>
            {guided.options.map(option => {
              const selected = (answering ? selection : guided.selectedOptionId) === option.id;
              return <label className={`guided-choice${selected ? " guided-choice-selected" : ""}`} key={option.id}>
                <input type="radio" name="guided-option" value={option.id} checked={selected} onChange={() => setSelection(option.id)} />
                <span>{option.label}{selected && !answering && <strong className="guided-choice-status">{guided.correct ? "Correct" : "Incorrect"}</strong>}</span>
              </label>;
            })}
          </fieldset>
          {answering ? <button type="submit" disabled={!selection || saving}>Submit answer</button>
            : <button type="button" disabled={saving} onClick={() => void send("advance")}>{questionNumber === questionCount ? "See results" : "Continue"}</button>}
        </form>
      </>}
    </div>
  </article>;
}
