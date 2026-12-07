import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import ClassUpdate from "./classUpdate";
jest.mock("axios");
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const teacher = () =>
  ({
    email: "teacher@school.test",
    classes: [
      {
        className: "Science",
        classPeriod: "period1",
        classRoster: ["student@school.test"],
        punishmentsThisWeek: 0,
      },
    ],
  }) as any;
beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.setItem("role", "TEACHER");
  sessionStorage.setItem("email", "teacher@school.test");
  sessionStorage.setItem("Authorization", "synthetic-jwt");
  (axios.get as jest.Mock).mockResolvedValue({
    data: [
      {
        studentEmail: "student@school.test",
        firstName: "Synthetic",
        lastName: "Student",
      },
    ],
  });
  jest.spyOn(window, "alert").mockImplementation(() => {});
  jest.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { jest.restoreAllMocks(); });

test("a one-student draft is not a saved roster until the guarded update succeeds", async () => {
  const original = { ...teacher(), rosterRevision: 7, classes: [{ ...teacher().classes[0], classRoster: ["student@school.test", "b@other.test", "c@other.test"] }] };
  let finish!: (value: any) => void;
  (axios.put as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<ClassUpdate teacher={original} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[2]);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
  expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(1);
  expect(screen.getByRole("status")).toHaveTextContent("Unsaved roster changes");
  expect(screen.queryByText(/Saved roster revision/)).not.toBeInTheDocument();
  expect(axios.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  expect(axios.put).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ expectedRosterRevision: 7, classToUpdate: expect.objectContaining({ classRoster: ["student@school.test"] }) }), expect.anything());
  expect(screen.queryByText("Roster saved.")).not.toBeInTheDocument();
  await act(async () => { finish({ data: { ...original, rosterRevision: 8, classes: [{ ...original.classes[0], classRoster: ["student@school.test"] }] } }); });
  expect(await screen.findByText("Roster saved.")).toBeInTheDocument();
  expect(screen.queryByText(/Unsaved roster changes/)).not.toBeInTheDocument();
  expect(original.classes[0].classRoster).toHaveLength(3);
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  expect(screen.queryByText("Roster saved.")).not.toBeInTheDocument();
  expect(screen.getByText(/Unsaved roster changes/)).toBeInTheDocument();
});

test.each([403, 409])("a failed %s save keeps its one-student draft and the old saved revision until reload", async status => {
  const original = { ...teacher(), rosterRevision: 4, classes: [{ ...teacher().classes[0], classRoster: ["student@school.test", "b@other.test", "c@other.test"] }] };
  (axios.put as jest.Mock).mockRejectedValue({ response: { status } });
  render(<ClassUpdate teacher={original} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[2]);
  fireEvent.click(screen.getAllByRole("button", { name: "Remove" })[1]);
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByRole("alert");
  expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(1);
  expect(screen.getByText(/Unsaved roster changes/)).toBeInTheDocument();
  expect(axios.put).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ expectedRosterRevision: 4 }), expect.anything());
  expect(screen.queryByText("Roster saved.")).not.toBeInTheDocument();
  (axios.get as jest.Mock).mockResolvedValueOnce({ data: original });
  fireEvent.click(screen.getByRole("button", { name: "Reload classes" }));
  await waitFor(() => expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(3));
  expect(screen.queryByText(/Unsaved roster changes/)).not.toBeInTheDocument();
  expect(axios.put).toHaveBeenCalledTimes(1);
});

test("the editor selects from valid classes and falls back when its selection disappears", async () => {
  const science = { ...teacher().classes[0] };
  const math = { ...science, className: "Math", classPeriod: "period2", classRoster: ["math@school.test"] };
  const source = { ...teacher(), classes: [{ className: "", classPeriod: "", classRoster: [] }, science, math] };
  const view = render(<ClassUpdate teacher={source} setPanelName={jest.fn()} />);
  const select = screen.getByRole("combobox", { name: "Select Class", exact: true }) as HTMLSelectElement;
  expect(screen.getByRole("option", { name: "Science · Period 1", selected: true })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: screen.getByRole("option", { name: "Math · Period 2" }).getAttribute("value") } });
  expect(screen.getByText("math@school.test")).toBeInTheDocument();
  view.rerender(<ClassUpdate teacher={{ ...source, classes: [source.classes[0], science] }} setPanelName={jest.fn()} />);
  expect(screen.getByRole("option", { name: "Science · Period 1", selected: true })).toBeInTheDocument();
  expect(screen.queryByText("math@school.test")).not.toBeInTheDocument();
});
test("teacher updates own class with a guarded revision", async () => {
  (axios.put as jest.Mock).mockImplementation((_url, payload) => Promise.resolve({ data: { ...teacher(), rosterRevision: 1, classes: [payload.classToUpdate] } }));
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await waitFor(() =>
    expect(axios.put).toHaveBeenCalledWith(
      "http://127.0.0.1:1/employees/v1/updateClass/teacher@school.test",
      {
        expectedRosterRevision: 0,
        createOnly: false,
        classToUpdate: {
          className: "Science",
          classPeriod: "period1",
          classRoster: ["student@school.test"],
        },
      },
      { headers: { Authorization: "Bearer synthetic-jwt" } },
    ),
  );
});
test("teacher deletes own class with its identity and revision", async () => {
  (axios.post as jest.Mock).mockResolvedValue({ data: { ...teacher(), rosterRevision: 1, classes: [] } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Delete Class" }));
  await waitFor(() =>
    expect(axios.post).toHaveBeenCalledWith(
      "http://127.0.0.1:1/employees/v1/deleteClass/teacher@school.test",
      expect.objectContaining({
        classToUpdate: expect.objectContaining({ className: "Science" }),
      }),
      expect.anything(),
    ),
  );
});
test("class authorization rejection preserves editing state and explains failure", async () => {
  (axios.put as jest.Mock).mockRejectedValue({ response: { status: 403 } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.getByText(/student@school.test/)).toBeInTheDocument();
});
test("roster read failure exits loading and explains permission denial", async () => {
  (axios.get as jest.Mock).mockRejectedValue({ response: { status: 403 } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.getByRole("button", { name: "Save Roster" })).not.toBeDisabled();
});

test("teacher creates a class with the existing student selected directly in the picker", async () => {
  (axios.put as jest.Mock).mockImplementation((_url, payload) => Promise.resolve({ data: { ...teacher(), rosterRevision: 1, classes: [payload.classToUpdate] } }));
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.change(screen.getAllByRole("combobox")[0], {
    target: { value: "new" },
  });
  fireEvent.change(screen.getByLabelText("Class Name"), {
    target: { value: "New Science" },
  });
  fireEvent.change(screen.getAllByRole("combobox")[1], {
    target: { value: "period2" },
  });
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.change(input, { target: { value: "Synthetic" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(
    await screen.findByRole("option", { name: /Synthetic Student/ }),
  );
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  await waitFor(() =>
    expect(axios.put).toHaveBeenCalledWith(
      "http://127.0.0.1:1/employees/v1/updateClass/teacher@school.test",
      {
        expectedRosterRevision: 0,
        createOnly: true,
        classToUpdate: {
          className: "New Science",
          classPeriod: "period2",
          classRoster: ["student@school.test"],
        },
      },
      expect.anything(),
    ),
  );
  await screen.findByText("Class created.");
  expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
});

async function pickStudent(name: string) {
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.change(input, { target: { value: name } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: new RegExp(name) }));
}

test.each(["Back to Classes", "Cancel"])("%s returns a clean editor to the selected class without a write", async action => {
  const source = teacher();
  source.classes.push({ ...source.classes[0], className: "History", classPeriod: "period2" });
  const selectedKey = JSON.stringify(["history", "period2"]);
  const onViewClasses = jest.fn();
  render(<ClassUpdate teacher={source} initialClassKey={selectedKey} onViewClasses={onViewClasses} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic.*student@school.test/);
  expect(screen.getByLabelText("Select Class")).toHaveValue(selectedKey);
  fireEvent.click(screen.getByRole("button", { name: action }));
  expect(window.confirm).not.toHaveBeenCalled();
  expect(onViewClasses).toHaveBeenCalledWith(selectedKey);
  expect(axios.put).not.toHaveBeenCalled();
  expect(axios.post).not.toHaveBeenCalled();
});

test.each([
  ["Back to Classes", "addition"],
  ["Cancel", "removal"],
  ["Back to Classes", "pending selection"],
])("%s protects an unsaved %s and only exits after confirmation", async (action, change) => {
  (axios.get as jest.Mock).mockResolvedValue({ data: [
    { studentEmail: "student@school.test", firstName: "Synthetic", lastName: "Student" },
    { studentEmail: "other@school.test", firstName: "Other", lastName: "Student" },
  ] });
  const confirm = jest.mocked(window.confirm).mockReturnValueOnce(false).mockReturnValueOnce(true);
  const onViewClasses = jest.fn();
  render(<ClassUpdate teacher={teacher()} onViewClasses={onViewClasses} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic.*student@school.test/);
  if (change === "removal") {
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  } else {
    await pickStudent("Other");
    if (change === "addition") fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  }
  fireEvent.click(screen.getByRole("button", { name: action }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("discard your unsaved roster changes"));
  expect(onViewClasses).not.toHaveBeenCalled();
  expect(screen.getByRole("status")).toHaveTextContent("Unsaved roster changes");
  if (change === "removal") {
    expect(screen.queryByRole("button", { name: "Remove" })).not.toBeInTheDocument();
  } else if (change === "addition") {
    expect(screen.getByText(/Other.*other@school.test/)).toBeInTheDocument();
  } else {
    expect(screen.getByLabelText("Select or Search for a Student")).toHaveValue("Other Student other@school.test");
  }
  fireEvent.click(screen.getByRole("button", { name: action }));
  expect(onViewClasses).toHaveBeenCalledTimes(1);
  expect(onViewClasses).toHaveBeenCalledWith(JSON.stringify(["science", "period1"]));
  expect(axios.put).not.toHaveBeenCalled();
  expect(axios.post).not.toHaveBeenCalled();
});

test("class creation combines staged and selected students once and displays the saved roster after reopening", async () => {
  const source = { ...teacher(), classes: [], rosterRevision: 5 };
  (axios.get as jest.Mock).mockResolvedValue({ data: [
    { studentEmail: "one@school.test", firstName: "First", lastName: "Student" },
    { studentEmail: "ONE@school.test", firstName: "Alias", lastName: "Student" },
    { studentEmail: "two@school.test", firstName: "Second", lastName: "Student" },
  ] });
  (axios.put as jest.Mock).mockImplementation((_, payload) => Promise.resolve({ data: {
    ...source, rosterRevision: 6, classes: [payload.classToUpdate],
  } }));
  const onUpdated = jest.fn();
  const editor = render(<ClassUpdate teacher={source} onUpdated={onUpdated} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "Geometry" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period3" } });
  await pickStudent("First");
  fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.keyDown(input, { key: "ArrowDown" });
  const second = await screen.findByRole("option", { name: /Second Student/ });
  expect(screen.queryByRole("option", { name: /Alias/ })).not.toBeInTheDocument();
  fireEvent.click(second);
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  await screen.findByText("Class created.");
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledWith(expect.any(String), {
    createOnly: true, expectedRosterRevision: 5,
    classToUpdate: { className: "Geometry", classPeriod: "period3", classRoster: ["one@school.test", "two@school.test"] },
  }, expect.anything());
  editor.unmount();
  render(<ClassUpdate teacher={onUpdated.mock.calls[0][0]} setPanelName={jest.fn()} />);
  expect(screen.getByRole("option", { name: "Geometry · Period 3", selected: true })).toBeInTheDocument();
  expect(await screen.findByText(/First.*one@school.test/)).toBeInTheDocument();
  expect(screen.getByText(/Second.*two@school.test/)).toBeInTheDocument();
});

test("a response with the class but missing the selected student offers a read-only recovery", async () => {
  const source = { ...teacher(), classes: [], rosterRevision: 4 };
  const saved = { ...source, rosterRevision: 5, classes: [{ className: "Geometry", classPeriod: "period3", classRoster: [] }] };
  const onUpdated = jest.fn();
  (axios.put as jest.Mock).mockResolvedValue({ data: saved });
  render(<ClassUpdate teacher={source} onUpdated={onUpdated} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "Geometry" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period3" } });
  await pickStudent("Synthetic");
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Reload classes to check what was saved");
  expect(screen.getByLabelText("Select or Search for a Student")).toHaveValue("Synthetic Student student@school.test");
  expect(screen.queryByText("Class created.")).not.toBeInTheDocument();
  expect(onUpdated).not.toHaveBeenCalled();
  (axios.get as jest.Mock).mockResolvedValueOnce({ data: saved });
  fireEvent.click(screen.getByRole("button", { name: "Reload classes" }));
  await screen.findByRole("option", { name: "Geometry · Period 3", selected: true });
  expect(screen.getByRole("button", { name: "Save Roster" })).toBeEnabled();
  expect(axios.put).toHaveBeenCalledTimes(1);
});


test("same-name classes select and delete only the requested period", async () => {
  const value = teacher();
  value.classes.push({ ...value.classes[0], classPeriod: "period2", classRoster: ["second@school.test"] });
  (axios.post as jest.Mock).mockResolvedValue({ data: { ...value, classes: [value.classes[0]], rosterRevision: 1 } });
  render(<ClassUpdate teacher={value} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Select Class"), { target: { value: JSON.stringify(["science", "period2"]) } });
  expect(screen.getByText(/second@school.test/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Delete Class" }));
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ expectedRosterRevision: 0, classToUpdate: expect.objectContaining({ classPeriod: "period2" }) }), expect.anything()));
});
test("conflicting removal preserves input and never claims success", async () => {
  (axios.put as jest.Mock).mockRejectedValue({ response: { status: 409 } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("input is preserved");
  expect(screen.queryByText("Roster saved.")).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Unsaved roster changes");
  expect(axios.put).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ classToUpdate: expect.objectContaining({ classRoster: [] }) }), expect.anything());
});

test("a saved roster updates its revision and preserves the chosen class after parent refresh", async () => {
  const original = teacher(); original.classes.push({ ...original.classes[0], classPeriod: "period2" });
  const saved = { ...original, rosterRevision: 1 };
  (axios.put as jest.Mock).mockResolvedValue({ data: saved });
  const callback = jest.fn(); const view = render(<ClassUpdate teacher={original} onUpdated={callback} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.change(screen.getByLabelText("Select Class"), { target: { value: JSON.stringify(["science", "period2"]) } });
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Roster saved");
  view.rerender(<ClassUpdate teacher={saved} onUpdated={callback} setPanelName={jest.fn()} />);
  expect(screen.getByLabelText("Select Class")).toHaveValue(JSON.stringify(["science", "period2"]));
  expect(callback).toHaveBeenCalledWith(saved);
});

test("first-class repeated submits issue only one creation request and then use the saved revision", async () => {
  let complete!: (response: any) => void;
  (axios.put as jest.Mock).mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  const callback = jest.fn();
  render(<ClassUpdate teacher={{ ...teacher(), classes: [], rosterRevision: 0 }} onUpdated={callback} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "First class" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period1" } });
  const form = screen.getByRole("form", { name: "Class roster editor" });
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Create Class" })).toBeDisabled();
  const saved = { ...teacher(), rosterRevision: 1, classes: [{ className: "First class", classPeriod: "period1", classRoster: [] }] };
  await act(async () => { complete({ data: saved }); });
  expect(screen.getByRole("status")).toHaveTextContent("Class created.");
  expect(callback).toHaveBeenCalledTimes(1);
  (axios.put as jest.Mock).mockResolvedValue({ data: { ...saved, rosterRevision: 2 } });
  fireEvent.submit(form);
  await screen.findByText("Roster saved.");
  expect(axios.put).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ createOnly: false, expectedRosterRevision: 1 }), expect.anything());
});

test("failed first-class save preserves the draft and releases the submission guard for retry", async () => {
  (axios.put as jest.Mock).mockRejectedValueOnce(new Error("offline")).mockImplementation((_url, payload) => Promise.resolve({ data: { ...teacher(), rosterRevision: 1, classes: [payload.classToUpdate] } }));
  render(<ClassUpdate teacher={{ ...teacher(), classes: [] }} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "First class" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period2" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Class Name")).toHaveValue("First class");
  expect(screen.getByLabelText("Class period")).toHaveValue("period2");
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  await screen.findByText("Class created.");
  expect(axios.put).toHaveBeenCalledTimes(2);
});
