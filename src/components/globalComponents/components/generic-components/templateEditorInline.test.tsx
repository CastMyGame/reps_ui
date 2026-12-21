import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createAssignmentTemplate, updateAssignmentTemplate } from "src/utils/api/assignmentApi";
import { TemplateEditorInline } from "./templateEditorInline";

jest.mock("src/utils/api/assignmentApi");

test("creates a copy-text template from scratch with explicit automatic completion", async () => {
  let id = 0;
  Object.defineProperty(window, "crypto", {configurable: true, value: {randomUUID: () => `local-choice-${++id}`}});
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
