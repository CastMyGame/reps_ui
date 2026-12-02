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
  expect(screen.getByText("Saved roster revision: 7")).toBeInTheDocument();
  expect(axios.put).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  expect(axios.put).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ expectedRosterRevision: 7, classToUpdate: expect.objectContaining({ classRoster: ["student@school.test"] }) }), expect.anything());
  expect(screen.queryByText("Roster saved.")).not.toBeInTheDocument();
  await act(async () => { finish({ data: { ...original, rosterRevision: 8, classes: [{ ...original.classes[0], classRoster: ["student@school.test"] }] } }); });
  expect(await screen.findByText("Roster saved.")).toBeInTheDocument();
  expect(screen.queryByText(/Unsaved roster changes/)).not.toBeInTheDocument();
  expect(screen.getByText("Saved roster revision: 8")).toBeInTheDocument();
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
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await screen.findByRole("alert");
  expect(screen.getAllByRole("button", { name: "Remove" })).toHaveLength(1);
  expect(screen.getByText(/Unsaved roster changes/)).toBeInTheDocument();
  expect(screen.getByText("Saved roster revision: 4")).toBeInTheDocument();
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
  const select = screen.getByRole("combobox", { name: "Class", exact: true }) as HTMLSelectElement;
  expect(screen.getByRole("option", { name: "Science · period1", selected: true })).toBeInTheDocument();
  fireEvent.change(select, { target: { value: screen.getByRole("option", { name: "Math · period2" }).getAttribute("value") } });
  expect(screen.getByText("math@school.test")).toBeInTheDocument();
  view.rerender(<ClassUpdate teacher={{ ...source, classes: [source.classes[0], science] }} setPanelName={jest.fn()} />);
  expect(screen.getByRole("option", { name: "Science · period1", selected: true })).toBeInTheDocument();
  expect(screen.queryByText("math@school.test")).not.toBeInTheDocument();
});
test("teacher updates own class with a guarded revision", async () => {
  (axios.put as jest.Mock).mockImplementation((_url, payload) => Promise.resolve({ data: { ...teacher(), rosterRevision: 1, classes: [payload.classToUpdate] } }));
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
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
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.getByText(/student@school.test/)).toBeInTheDocument();
});
test("roster read failure exits loading and explains permission denial", async () => {
  (axios.get as jest.Mock).mockRejectedValue({ response: { status: 403 } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Access denied");
  expect(screen.getByRole("button", { name: "Submit" })).not.toBeDisabled();
});

test("teacher creates a new class with an existing school student", async () => {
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
  fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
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
});


test("same-name classes select and delete only the requested period", async () => {
  const value = teacher();
  value.classes.push({ ...value.classes[0], classPeriod: "period2", classRoster: ["second@school.test"] });
  (axios.post as jest.Mock).mockResolvedValue({ data: { ...value, classes: [value.classes[0]], rosterRevision: 1 } });
  render(<ClassUpdate teacher={value} setPanelName={jest.fn()} />);
  fireEvent.change(screen.getByLabelText("Class"), { target: { value: JSON.stringify(["science", "period2"]) } });
  expect(screen.getByText(/second@school.test/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Delete Class" }));
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ expectedRosterRevision: 0, classToUpdate: expect.objectContaining({ classPeriod: "period2" }) }), expect.anything()));
});
test("conflicting removal preserves input and never claims success", async () => {
  (axios.put as jest.Mock).mockRejectedValue({ response: { status: 409 } });
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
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
  fireEvent.change(screen.getByLabelText("Class"), { target: { value: JSON.stringify(["science", "period2"]) } });
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Roster saved");
  view.rerender(<ClassUpdate teacher={saved} onUpdated={callback} setPanelName={jest.fn()} />);
  expect(screen.getByLabelText("Class")).toHaveValue(JSON.stringify(["science", "period2"]));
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
  expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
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
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Class Name")).toHaveValue("First class");
  expect(screen.getByLabelText("Class period")).toHaveValue("period2");
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await screen.findByText("Class created.");
  expect(axios.put).toHaveBeenCalledTimes(2);
});
