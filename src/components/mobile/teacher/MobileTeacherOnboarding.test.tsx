import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import axios from "axios";
import { get } from "../../../utils/api/api";
import MobileTeacherHome from "./MobileTeacherHome";
import MobileTeacherClasses from "./MobileTeacherClasses";
import MobileTeacherAddStudent from "./MobileTeacherAddStudent";
jest.mock("axios");
jest.mock("../../../utils/api/api", () => ({ get: jest.fn() }));
jest.mock("../../../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("../../globalComponents/EmailCapabilityIndicator", () => () => null);
jest.mock("./MobileTeacherShell", () => ({ __esModule: true, default: ({ children }: any) => <main>{children}</main> }));

const student = { studentEmail: "child@school.test", firstName: "Synthetic", lastName: "Child" };
const classItem = { className: "Math", classPeriod: "period1", classRoster: [] as string[] };
const teacher = (classes: any[] = []) => ({ email: "teacher@school.test", firstName: "Teacher", rosterRevision: 0, classes });
beforeEach(() => {
  jest.resetAllMocks();
  (get as jest.Mock).mockResolvedValue({ teacher: teacher() });
  (axios.get as jest.Mock).mockResolvedValue({ data: [student] });
  (axios.post as jest.Mock).mockResolvedValue({ data: [student] });
});

test("mobile dashboard retries a failed load then opens the existing first-class editor", async () => {
  (get as jest.Mock).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ teacher: teacher() });
  render(<MemoryRouter initialEntries={["/m/teacher"]}><Routes>
    <Route path="/m/teacher" element={<MobileTeacherHome />} />
    <Route path="/m/teacher/classes" element={<MobileTeacherClasses />} />
  </Routes></MemoryRouter>);
  expect(screen.getByRole("status")).toHaveTextContent("Loading your classroom");
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load your classroom");
  fireEvent.click(screen.getByRole("button", { name: "Retry classroom" }));
  fireEvent.click(await screen.findByRole("button", { name: "Create your first class" }));
  expect(await screen.findByLabelText("Class Name")).toBeInTheDocument();
});

test("mobile classroom counts refresh when returning home after a class save", async () => {
  let current = teacher();
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, classes: [payload.classToUpdate], rosterRevision: 1 };
    return Promise.resolve({ data: current });
  });
  const HomeLink = () => { const navigate = useNavigate(); return <button onClick={() => navigate("/m/teacher")}>Back home</button>; };
  render(<MemoryRouter initialEntries={["/m/teacher"]}><Routes>
    <Route path="/m/teacher" element={<MobileTeacherHome />} />
    <Route path="/m/teacher/classes" element={<><HomeLink /><MobileTeacherClasses /></>} />
  </Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Create your first class" }));
  fireEvent.change(await screen.findByLabelText("Class Name"), { target: { value: "Math" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period1" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  await screen.findByText("Class created.");
  fireEvent.click(screen.getByRole("button", { name: "Back home" }));
  const summary = await screen.findByRole("region", { name: "Your classroom" });
  expect(within(summary).getByText("class").previousSibling).toHaveTextContent("1");
  expect(within(summary).getByText("students").previousSibling).toHaveTextContent("0");
  expect(screen.queryByRole("button", { name: "Create your first class" })).not.toBeInTheDocument();
});

test("mobile class load error has retry and empty state opens the class form", async () => {
  (get as jest.Mock).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ teacher: teacher() });
  render(<MemoryRouter><MobileTeacherClasses /></MemoryRouter>);
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load your classes");
  expect(screen.queryByRole("button", { name: "Create Class" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry classes" }));
  fireEvent.click(await screen.findByRole("button", { name: "Create your first class" }));
  expect(screen.getByLabelText("Class Name")).toBeInTheDocument();
});

test("saving enrollment refreshes mobile roster names and counts; removal clears them", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: teacher([classItem]) });
  (axios.put as jest.Mock).mockImplementation((_, payload) => Promise.resolve({ data: {
    ...teacher(), rosterRevision: payload.expectedRosterRevision + 1, classes: [payload.classToUpdate],
  } }));
  render(<MemoryRouter><MobileTeacherClasses /></MemoryRouter>);
  await screen.findByText("0 students");
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.change(input, { target: { value: "Synthetic" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: /Synthetic Child/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByText("Roster saved.");
  expect(await screen.findByText("Synthetic Child", { selector: ".mobile-class-roster span" })).toBeInTheDocument();
  expect(screen.getByText("1 students")).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledWith(expect.stringContaining("getByEmailList"), [student.studentEmail], expect.anything());
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await waitFor(() => expect(screen.getByText("0 students")).toBeInTheDocument());
  expect(screen.queryByText("Synthetic Child", { selector: ".mobile-class-roster span" })).not.toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("failed profile refresh after save retains class and offers retry without repeating the write", async () => {
  const current = teacher([{ ...classItem, classRoster: [student.studentEmail] }]);
  (get as jest.Mock).mockResolvedValue({ teacher: current });
  (axios.post as jest.Mock).mockResolvedValueOnce({ data: [student] }).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: [student] });
  (axios.put as jest.Mock).mockResolvedValue({ data: { ...current, rosterRevision: 1 } });
  render(<MemoryRouter><MobileTeacherClasses /></MemoryRouter>);
  await screen.findByText("Synthetic Child", { selector: ".mobile-class-roster span" });
  await screen.findByText(/Synthetic.*child@school.test/);
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByText("Roster saved.");
  expect(await screen.findByRole("alert")).toHaveTextContent("saved classes are unchanged");
  expect(screen.getByText("1 students")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry student names" }));
  await screen.findByText("Synthetic Child", { selector: ".mobile-class-roster span" });
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(get).toHaveBeenCalledTimes(1);
});

test("older mobile profile responses cannot restore removed roster names", async () => {
  let finish!: (response: any) => void;
  const current = teacher([{ ...classItem, classRoster: [student.studentEmail] }]);
  (get as jest.Mock).mockResolvedValue({ teacher: current });
  (axios.post as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  (axios.put as jest.Mock).mockResolvedValue({ data: { ...current, rosterRevision: 1, classes: [classItem] } });
  render(<MemoryRouter><MobileTeacherClasses /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByText("Roster saved.");
  await act(async () => { finish({ data: [student] }); });
  expect(screen.getByText("0 students")).toBeInTheDocument();
  expect(screen.queryByText("Synthetic Child", { selector: ".mobile-class-roster span" })).not.toBeInTheDocument();
});

test.each([
  ["/m/teacher", "Enroll existing student", "existing"],
  ["/m/teacher", "Create and enroll new student", "new"],
  ["/m/teacher/classes", "Enroll existing student", "existing"],
  ["/m/teacher/classes", "Create and enroll new student", "new"],
])("mobile %s opens %s and refreshes classes and home after enrollment", async (entry, action, mode) => {
  let current = teacher([classItem]);
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.post as jest.Mock).mockImplementation(url => Promise.resolve({ data: url.includes("newStudent") ? { student } : [student] }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, classes: [payload.classToUpdate], rosterRevision: 1 };
    return Promise.resolve({ data: current });
  });
  const HomeLink = () => { const navigate = useNavigate(); return <button onClick={() => navigate("/m/teacher")}>Back home</button>; };
  render(<MemoryRouter initialEntries={[entry]}><Routes>
    <Route path="/m/teacher" element={<MobileTeacherHome />} />
    <Route path="/m/teacher/classes" element={<><HomeLink /><MobileTeacherClasses /></>} />
    <Route path="/m/teacher/add-student" element={<MobileTeacherAddStudent />} />
  </Routes></MemoryRouter>);
  fireEvent.click(await screen.findByRole("button", { name: new RegExp(`^${action}`) }));
  expect(screen.getByLabelText("Student option")).toHaveValue(mode);
  await waitFor(() => expect(screen.getByRole("button", { name: "Add student to class" })).toBeEnabled());
  if (mode === "existing") {
    fireEvent.change(screen.getByLabelText("Existing student"), { target: { value: student.studentEmail } });
  } else {
    fireEvent.change(screen.getByLabelText("First name"), { target: { value: student.firstName } });
    fireEvent.change(screen.getByLabelText("Last name"), { target: { value: student.lastName } });
    fireEvent.change(screen.getByLabelText("Student email"), { target: { value: student.studentEmail } });
    fireEvent.change(screen.getByLabelText("Grade"), { target: { value: "8" } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  fireEvent.click(await screen.findByRole("button", { name: "View my classes" }));
  expect(await screen.findByText("Synthetic Child", { selector: ".mobile-class-roster span" })).toBeInTheDocument();
  expect(screen.getByText("1 students")).toBeInTheDocument();
  expect((axios.post as jest.Mock).mock.calls.filter(([url]) => url.includes("newStudent"))).toHaveLength(mode === "new" ? 1 : 0);
  fireEvent.click(screen.getByRole("button", { name: "Back home" }));
  const summary = await screen.findByRole("region", { name: "Your classroom" });
  expect(within(summary).getByText("student").previousSibling).toHaveTextContent("1");
});
