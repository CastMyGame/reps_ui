import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAssignmentTemplate, updateAssignmentTemplate } from "src/utils/api/assignmentApi";
import { TemplateEditorInline } from "./templateEditorInline";

jest.mock("src/utils/api/assignmentApi");

beforeEach(() => {
  jest.clearAllMocks();
  let id = 0;
  Object.defineProperty(window, "crypto", {configurable: true, value: {randomUUID: () => `local-choice-${++id}`}});
});

test.each([1, 2])("duplicating a guided version %i preserves automatic completion and progression settings", async version => {
  const options = ["Ask", "Guess", "Ignore", "Leave"].map((label, index) => ({id: `choice-${index}`, label, correct: index === 0}));
  const corrective = {id: "corrective", prompt: "How can you get help?", explanation: "Ask the teacher.", options};
  const primary = {id: "primary", prompt: "What should you do?", title: "Ask for help", passageBody: "Prepare for class.", options};
  const source = {id: "system", name: "REPS default", infractionName: "Dress Code", level: 1, guidedFormatVersion: version,
    completionPolicy: "AUTOMATIC", passingPercent: 65, explanationSeconds: 27, randomizeGuidedAnswers: false,
    questions: version === 1 ? [{...primary, correctiveScenario: corrective}] : [],
    learningObjectives: version === 2 ? [{id: "objective", title: "Prepare", primaryVariants: [
      {...primary, correctiveScenarioIds: [corrective.id]}, {...primary, id: "alternate", correctiveScenarioIds: [corrective.id]},
    ], correctiveScenarios: [corrective]}] : undefined};
  (createAssignmentTemplate as jest.Mock).mockClear().mockResolvedValue({id: "teacher-copy"});
  render(<TemplateEditorInline source={source as any} copy catalog={[{infractionName: "Dress Code", infractionLevel: "1"}]} onCancel={jest.fn()} onSaved={jest.fn()} />);
  fireEvent.change(screen.getAllByLabelText("Primary question")[0], {target: {value: "What is your first step?"}});
  fireEvent.click(screen.getByRole("button", {name: "Save assignment"}));
  await waitFor(() => expect(createAssignmentTemplate).toHaveBeenCalledWith(expect.objectContaining({guidedFormatVersion: version,
    completionPolicy: "AUTOMATIC", passingPercent: 65, explanationSeconds: 27, randomizeGuidedAnswers: false})));
  const payload = (createAssignmentTemplate as jest.Mock).mock.calls[0][0];
  if (version === 1) expect(payload.questions[0].correctiveScenario).toEqual(corrective);
  else expect(payload.learningObjectives[0]).toMatchObject({correctiveScenarios: [corrective], primaryVariants: [
    expect.objectContaining({prompt: "What is your first step?"}), expect.objectContaining({id: "alternate"}),
  ]});
});

test("creates a copy-text template from scratch with explicit automatic completion", async () => {
  const saved = jest.fn();
  (createAssignmentTemplate as jest.Mock).mockResolvedValue({id: "teacher-copy", name: "Practice"});
  render(<TemplateEditorInline catalog={[{infractionName: "Dress Code", infractionLevel: "1"}]} onCancel={jest.fn()} onSaved={saved} />);
  fireEvent.change(screen.getByLabelText("Assignment name"), {target: {value: "Practice"}});
  fireEvent.change(screen.getByLabelText("Infraction"), {target: {value: "Dress Code"}});
  fireEvent.change(screen.getByLabelText("Assignment format"), {target: {value: "copy"}});
  fireEvent.change(screen.getByLabelText("Question text"), {target: {value: "What can you do?"}});
  ["Ask", "Guess", "Leave", "Ignore"].forEach((label, index) => fireEvent.change(screen.getByLabelText(`Choice ${index + 1}`), {target: {value: label}}));
  fireEvent.click(screen.getByLabelText("Correct choice 1"));
  fireEvent.change(screen.getByLabelText("Passage to copy"), {target: {value: "Ask the teacher."}});
  fireEvent.click(screen.getByRole("button", {name: "Save assignment"}));
  await waitFor(() => expect(saved).toHaveBeenCalledWith({id: "teacher-copy", name: "Practice"}));
  expect(createAssignmentTemplate).toHaveBeenCalledWith(expect.objectContaining({ completionPolicy: "AUTOMATIC", createdBySystem: false,
    questions: [expect.objectContaining({options: expect.arrayContaining([expect.objectContaining({label: "Ask", correct: true})]),
      retry: expect.objectContaining({enabled: true, textToCopy: "Ask the teacher."})})] }));
  expect(updateAssignmentTemplate).not.toHaveBeenCalled();
});
