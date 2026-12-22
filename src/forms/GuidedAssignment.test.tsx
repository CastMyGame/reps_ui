import React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import GuidedAssignment from "./GuidedAssignment";
import { AssignmentView, assignmentError, changeAssignment, loadAssignment } from "../utils/api/assignmentLifecycle";

jest.mock("../utils/api/assignmentLifecycle");

const initial: AssignmentView = {
  caseId: "case", caseStatus: "OPEN", available: true, recoveryRequired: false,
  work: { version: 0, state: "ASSIGNED", answers: {}, submissions: [] },
  guided: { attempt: 1, questionNumber: 1, questionCount: 5, questionId: "q1", step: "PRIMARY",
    context: "Read the classroom expectations.", prompt: "What should you do?", remainingMillis: 0, passingScore: 80,
    options: [{ id: "ask", label: "Ask the teacher" }, { id: "leave", label: "Leave class" }] },
};

const change = changeAssignment as jest.MockedFunction<typeof changeAssignment>;
function response(overrides: Partial<NonNullable<AssignmentView["guided"]>>, version = 1): AssignmentView {
  return { ...initial, work: { ...initial.work, version }, guided: { ...initial.guided!, ...overrides } };
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(document, "hidden", "get").mockReturnValue(false);
  Object.defineProperty(window, "crypto", { configurable: true, value: { randomUUID: () => "00000000-0000-4000-8000-000000000000" } });
  (assignmentError as jest.Mock).mockReturnValue("Could not save your progress.");
});

afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

test("an unsaved guided answer reports a conflict when refreshing leaves the same question", async () => {
  change.mockRejectedValueOnce({response: {status: 409}});
  jest.mocked(loadAssignment).mockResolvedValueOnce(initial);
  render(<GuidedAssignment initial={initial} />);
  fireEvent.click(screen.getByRole("radio", {name: "Ask the teacher"}));
  fireEvent.click(screen.getByRole("button", {name: "Submit answer"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("The latest question is shown. Please try again.");
  expect(screen.getByRole("button", {name: "Submit answer"})).toBeEnabled();
});

test("the student can change a selection before commitment and an incorrect answer presents the corrective scenario", async () => {
  change.mockResolvedValueOnce(response({ step: "CORRECTIVE", prompt: "How can you ask for help?", context: undefined }));
  render(<GuidedAssignment initial={initial} />);
  const submit = screen.getByRole("button", { name: "Submit answer" });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole("radio", { name: "Ask the teacher" }));
  fireEvent.click(screen.getByRole("radio", { name: "Leave class" }));
  fireEvent.click(submit);
  expect(await screen.findByRole("heading", { name: "How can you ask for help?" })).toBeVisible();
  expect(screen.getByText(/That answer was incorrect/)).toBeVisible();
  expect(change).toHaveBeenCalledWith("case", "guided", expect.objectContaining({ attempt: 1, currentQuestionId: "q1", optionId: "leave", guidedStep: "PRIMARY" }));
  expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
});

test("explanation renders the saved time, uses visibility signals, and waits for the server to enable Continue", async () => {
  jest.useFakeTimers();
  const saved = response({ step: "EXPLANATION", correctAnswer: "Ask the teacher", explanation: "The teacher can clarify.", remainingMillis: 12_000 });
  change.mockResolvedValue({ ...saved, work: { ...saved.work, version: 2 } });
  render(<GuidedAssignment initial={saved} />);
  expect(screen.getByText("12 seconds")).toBeVisible();
  expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  await act(async () => { jest.advanceTimersByTime(850); });
  expect(change).toHaveBeenCalledWith("case", "guided", expect.objectContaining({ guidedAction: "observe", version: 1 }));
  jest.spyOn(document, "hidden", "get").mockReturnValue(true);
  await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(change).toHaveBeenLastCalledWith("case", "guided", expect.objectContaining({ guidedAction: "pause" }));
  const calls = change.mock.calls.length;
  await act(async () => { jest.advanceTimersByTime(1500); });
  expect(change).toHaveBeenCalledTimes(calls);
  jest.spyOn(document, "hidden", "get").mockReturnValue(false);
  change.mockResolvedValueOnce(response({ step: "EXPLANATION", remainingMillis: 0 }, 3));
  await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
  expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
});

test("failed results show the final score and explicitly start a new attempt", async () => {
  change.mockResolvedValueOnce(response({ attempt: 2 }));
  render(<GuidedAssignment initial={response({ step: "FAILED", score: 60, questionNumber: 5 })} />);
  expect(screen.getByText("60%")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Start a new attempt" }));
  await waitFor(() => expect(screen.getByText("Question 1 of 5")).toBeVisible());
  expect(change).toHaveBeenCalledWith("case", "guided", expect.objectContaining({ guidedAction: "retry", attempt: 1 }));
});

test.each(["PRIMARY", "CORRECTIVE"] as const)("a saved correct %s answer opens the next question without a second write", async step => {
  const original = response({ step });
  change.mockResolvedValueOnce(response({ step: "PRIMARY", questionNumber: 2, questionId: "q2", prompt: "Next question" }, 2));
  render(<GuidedAssignment initial={original} />);
  fireEvent.click(screen.getByRole("radio", { name: "Ask the teacher" }));
  expect(change).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));
  expect(await screen.findByRole("heading", { name: "Next question" })).toBeVisible();
  expect(screen.queryByRole("button", { name: "Continue" })).not.toBeInTheDocument();
  expect(change).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledWith("case", "guided", expect.objectContaining({ guidedAction: "answer", guidedStep: step, optionId: "ask" }));
});

test("the final saved pass offers Return to Home without writing another assignment action", async () => {
  const home = jest.fn();
  const finalQuestion = response({ step: "CORRECTIVE", questionNumber: 5, questionId: "q5" });
  change.mockResolvedValueOnce({ ...response({ step: "PASSED", questionNumber: 5, score: 80 }, 2), caseStatus: "CLOSED" });
  render(<GuidedAssignment initial={finalQuestion} onReturnHome={home} />);
  fireEvent.click(screen.getByRole("radio", { name: "Ask the teacher" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit answer" }));
  expect(await screen.findByRole("heading", { name: "Assignment complete" })).toBeVisible();
  expect(screen.getByText("Your referral was closed automatically.")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Return to Home" }));
  expect(home).toHaveBeenCalledTimes(1);
  expect(change).toHaveBeenCalledTimes(1);
});
