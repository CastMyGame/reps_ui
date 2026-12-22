import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RestorativeResolutionDialog from "./RestorativeResolutionDialog";
import { AssignmentView, assignmentError, changeAssignment, loadAssignment } from "../../../utils/api/assignmentLifecycle";

jest.mock("../../../utils/api/assignmentLifecycle");

const open: AssignmentView = {
  caseId: "case", caseStatus: "OPEN", available: true, recoveryRequired: false, canResolveRestoratively: true,
  work: { version: 3, state: "IN_PROGRESS", answers: {}, submissions: [] },
};
const saved: AssignmentView = {
  ...open, caseStatus: "CLOSED", canResolveRestoratively: false,
  work: { ...open.work, version: 4, state: "STAFF_RESOLVED",
    restorativeResolution: { teacherEmail: "teacher@example.test", resolvedAt: "2026-12-08T11:00:00Z", reason: "Conversation" } },
};

beforeEach(() => {
  jest.resetAllMocks();
  Object.defineProperty(window, "crypto", {configurable: true, value: {randomUUID: () => "11111111-1111-4111-8111-111111111111"}});
  jest.mocked(loadAssignment).mockResolvedValue(open);
  jest.mocked(assignmentError).mockReturnValue("Could not save. Try again.");
});

test("asks for a reason and confirmation, and keeps the reason and action ID across a failed request", async () => {
  const resolved = jest.fn();
  jest.mocked(changeAssignment).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(saved);
  render(<RestorativeResolutionDialog id="case" onClose={jest.fn()} onResolved={resolved} />);
  const submit = await screen.findByRole("button", {name: "Resolve through restorative conversation"});
  fireEvent.click(submit);
  expect(screen.getByRole("alert")).toHaveTextContent("Enter a reason");
  fireEvent.change(screen.getByRole("textbox", {name: "Resolution reason"}), {target: {value: "Conversation"}});
  fireEvent.click(submit);
  expect(screen.getByRole("alert")).toHaveTextContent("Confirm that the restorative conversation took place");
  expect(changeAssignment).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(submit);
  expect(await screen.findByText("Could not save. Try again.")).toBeVisible();
  expect(screen.getByRole("textbox", {name: "Resolution reason"})).toHaveValue("Conversation");
  expect(resolved).not.toHaveBeenCalled();
  fireEvent.click(submit);
  await waitFor(() => expect(resolved).toHaveBeenCalledWith(saved));
  expect(jest.mocked(changeAssignment).mock.calls[0]).toEqual(jest.mocked(changeAssignment).mock.calls[1]);
});

test("Cancel never sends a resolution", async () => {
  const close = jest.fn();
  render(<RestorativeResolutionDialog id="case" onClose={close} onResolved={jest.fn()} />);
  fireEvent.change(await screen.findByRole("textbox", {name: "Resolution reason"}), {target: {value: "Draft reason"}});
  fireEvent.click(screen.getByRole("button", {name: "Cancel"}));
  expect(close).toHaveBeenCalledTimes(1);
  expect(changeAssignment).not.toHaveBeenCalled();
});
