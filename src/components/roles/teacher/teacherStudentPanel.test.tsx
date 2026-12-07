import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import TeacherStudentPanel from "./teacherStudentPanel";
import { classKey } from "src/utils/roster";
jest.mock("axios");
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("src/utils/api/api", () => ({ get: jest.fn() }));
jest.mock("jspdf-autotable", () => ({}));
jest.mock("src/components/globalComponents/dataDisplay/incidentsByType", () => ({ IncidentByTypePieChart: () => null }));
jest.mock("src/components/globalComponents/dataDisplay/studentReferralsByBehavior", () => () => null);
jest.mock("ag-grid-react", () => ({ AgGridReact: ({ rowData }: any) => <div aria-label="Roster names">{rowData.map((row: any) => row.fullName).join(", ")}</div> }));
const student = { studentEmail: "child@school.test", firstName: "Synthetic", lastName: "Child", grade: 8 };
const math = { className: "Math", classPeriod: "period1", classRoster: [student.studentEmail] };
const science = { className: "Science", classPeriod: "period2", classRoster: [] };
const blank = { className: "", classPeriod: "", classRoster: [] };
const secondStudent = { ...student, studentEmail: "second@school.test", firstName: "Another", lastName: "Learner" };
const populatedScience = { ...science, classRoster: [secondStudent.studentEmail] };
const forbidden = () => Object.assign(new Error("Request failed with status code 403"), {
  response: { status: 403, data: "Access denied" },
});
const overview = (classes: any[]) => ({ teacher: { email: "teacher@school.test", classes } } as any);
beforeEach(() => {
  jest.resetAllMocks();
  (axios as any).isAxiosError = jest.fn().mockReturnValue(false);
  (axios.post as jest.Mock).mockResolvedValue({ data: [student] });
});

test("empty roster view offers the existing first-class action without requesting profiles", async () => {
  const setPanelName = jest.fn();
  render(<TeacherStudentPanel data={overview([])} setPanelName={setPanelName} />);
  fireEvent.click(screen.getByRole("button", { name: "Create your first class" }));
  expect(setPanelName).toHaveBeenCalledWith("classUpdate");
  expect(axios.post).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
});

test("roster refresh selects a remaining class and clears removed students", async () => {
  const view = render(<TeacherStudentPanel data={overview([blank, math, science])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(math));
  view.rerender(<TeacherStudentPanel data={overview([blank, science])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(science)));
  expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("a 403 keeps the populated class controls visible and retries name enrichment", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  (axios.post as jest.Mock).mockRejectedValueOnce(forbidden()).mockResolvedValue({ data: [student] });
  try {
    render(<TeacherStudentPanel data={overview([blank, math])} setPanelName={jest.fn()} />);
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(math));
    expect(screen.getByRole("heading", { name: "Math" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Math · Period 1" })).toBeInTheDocument();
    expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: "Retry roster" }));
    await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(math));
    expect(axios.post).toHaveBeenCalledTimes(2);
  } finally { log.mockRestore(); }
});

test("a delayed previous roster response cannot overwrite refreshed student names", async () => {
  let complete!: (response: any) => void;
  (axios.post as jest.Mock).mockReturnValueOnce(new Promise(resolve => { complete = resolve; }));
  const view = render(<TeacherStudentPanel data={overview([math])} setPanelName={jest.fn()} />);
  view.rerender(<TeacherStudentPanel data={overview([science])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement());
  await act(async () => { complete({ data: [student] }); });
  expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
});

test("a blank saved class cannot hide the initial populated class or change saved classes", async () => {
  const data = overview([blank, math]);
  const savedClasses = JSON.stringify(data.teacher.classes);
  render(<TeacherStudentPanel data={data} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(math));
  expect(screen.getByRole("heading", { name: "Math" })).toBeInTheDocument();
  expect(screen.getAllByRole("option").map(option => (option as HTMLOptionElement).value))
    .toEqual(["", classKey(math)]);
  expect(JSON.stringify(data.teacher.classes)).toBe(savedClasses);
});

test("switching valid classes shows their own students and preserves a valid selection on refresh", async () => {
  (axios.post as jest.Mock).mockResolvedValue({ data: [student, secondStudent] });
  const view = render(<TeacherStudentPanel data={overview([math, populatedScience])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Roster names")).not.toHaveTextContent("Another Learner");
  fireEvent.change(screen.getByLabelText("Select Class:"), { target: { value: classKey(populatedScience) } });
  expect(screen.getByLabelText("Roster names")).toHaveTextContent("Another Learner");
  expect(screen.getByLabelText("Roster names")).not.toHaveTextContent("Synthetic Child");
  view.rerender(<TeacherStudentPanel data={overview([blank, math, populatedScience])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Another Learner"));
  expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(populatedScience));
  expect(screen.getByRole("heading", { name: "Science" })).toBeInTheDocument();
});

test("a failed refreshed lookup clears previously visible student profiles", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    const view = render(<TeacherStudentPanel data={overview([math])} setPanelName={jest.fn()} />);
    await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
    (axios.post as jest.Mock).mockRejectedValueOnce(forbidden());
    view.rerender(<TeacherStudentPanel data={overview([blank, populatedScience])} setPanelName={jest.fn()} />);
    expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(populatedScience));
    expect(screen.getByRole("heading", { name: "Science" })).toBeInTheDocument();
    expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
    expect(screen.queryByText("Synthetic Child")).not.toBeInTheDocument();
  } finally { log.mockRestore(); }
});

test("an older pending success cannot disclose profiles after the current lookup returns 403", async () => {
  let complete!: (response: any) => void;
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  (axios.post as jest.Mock)
    .mockReturnValueOnce(new Promise(resolve => { complete = resolve; }))
    .mockRejectedValueOnce(forbidden());
  try {
    const view = render(<TeacherStudentPanel data={overview([math])} setPanelName={jest.fn()} />);
    view.rerender(<TeacherStudentPanel data={overview([blank, populatedScience])} setPanelName={jest.fn()} />);
    await screen.findByRole("alert");
    await act(async () => { complete({ data: [student] }); });
    expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(populatedScience));
    expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
    expect(screen.queryByText("Synthetic Child")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry roster" })).toBeInTheDocument();
  } finally { log.mockRestore(); }
});

test("a blank-only saved class leaves no invisible selection and performs no profile lookup", async () => {
  render(<TeacherStudentPanel data={overview([blank])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.queryByRole("status")).not.toBeInTheDocument());
  expect(screen.getByLabelText("Select Class:")).toHaveValue("");
  expect(screen.getAllByRole("option")).toHaveLength(1);
  expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
  expect(axios.post).not.toHaveBeenCalled();
});
