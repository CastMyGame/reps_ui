import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import TeacherDashboard from "./teacherDashboard";
import { get } from "src/utils/api/api";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";

jest.mock("axios");
jest.mock("src/utils/api/api", () => ({ get: jest.fn(), handleLogout: jest.fn() }));
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("src/components/globalComponents/updatedLanding/navigation-loggedIn", () => ({
  NavigationLoggedIn: ({ setPanelName }: any) => <nav>
    <button onClick={() => setPanelName("overview")}>Dashboard</button>
    <button onClick={() => setPanelName("classUpdate")}>Edit classes</button>
    <button onClick={() => setPanelName("student")}>Classes</button>
  </nav>,
}));
jest.mock("./teacherOverview", () => ({ __esModule: true, default: ({ students }: any) =>
  <div aria-label="Overview students">{students.map((s: any) => `${s.firstName} ${s.lastName}`).join(", ")}</div> }));
jest.mock("./teacherStudentPanel", () => ({ __esModule: true, default: ({ data }: any) => <div aria-label="Class rosters">{data.teacher.classes.flatMap((c: any) => c.classRoster).join(", ")}</div> }));
jest.mock("./FTCpanel", () => () => null);
jest.mock("src/components/globalComponents/referrals/createPunishmentPanel", () => () => null);
jest.mock("src/components/globalComponents/referrals/globalPunishmentPanel", () => () => null);
jest.mock("src/components/globalComponents/detentionWidget", () => () => null);
jest.mock("src/components/globalComponents/issWidget", () => () => null);
jest.mock("src/components/globalComponents/referrals/levelThreePanel", () => () => null);
jest.mock("src/components/globalComponents/components/generic-components/classAnnouncement", () => () => null);
jest.mock("src/security/contactUsModal", () => ({ ContactUsModal: () => null }));
jest.mock("src/components/roles/student/LoadingWheelPanel", () => () => null);
jest.mock("src/components/globalComponents/spendPage/spend-page", () => () => null);
jest.mock("src/components/globalComponents/referrals/createOfficeReferral", () => () => null);
jest.mock("src/components/globalComponents/components/generic-components/manageSpottersPopup", () => ({ ManageSpottersPopup: () => null }));
jest.mock("src/components/globalComponents/components/generic-components/teacherAssignmentTemplateModel", () => ({ TeacherAssignmentTemplatesPanel: () => null }));
jest.mock("src/components/globalComponents/trackedBehaviorPanel", () => () => null);

const student = { studentEmail: "child@school.test", firstName: "Synthetic", lastName: "Child" };
const classItem = { className: "Science", classPeriod: "period1", classRoster: [student.studentEmail] };
const employee = (classes: any[] = []) => ({ email: "teacher@school.test", classes, rosterRevision: 0 });
function HistoryControls() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return <><span aria-label="Current route">{pathname}</span><button onClick={() => navigate(-1)}>Back</button><button onClick={() => navigate(1)}>Forward</button></>;
}
const renderDashboard = (path = "/dashboard/teacher") => render(<MemoryRouter initialEntries={[path]}>
  <HistoryControls /><Routes><Route path="/dashboard/teacher/*" element={<TeacherDashboard />} /></Routes>
</MemoryRouter>);
beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.setItem("Authorization", "synthetic-token");
  (axios.get as jest.Mock).mockResolvedValue({ data: [student] });
  (axios.post as jest.Mock).mockResolvedValue({ data: [student] });
});

test("dashboard loading and error resolve through retry to an actionable empty state", async () => {
  let reject!: (error: Error) => void;
  (get as jest.Mock).mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }))
    .mockResolvedValue({ teacher: employee() });
  renderDashboard();
  expect(screen.getByRole("status")).toHaveTextContent("Loading your dashboard");
  await act(async () => { reject(new Error("offline")); });
  expect(screen.getByRole("alert")).toHaveTextContent("could not load your dashboard");
  fireEvent.click(screen.getByRole("button", { name: "Retry dashboard" }));
  fireEvent.click(await screen.findByRole("button", { name: "Create your first class" }));
  expect(screen.getByLabelText("Class Name")).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
});

test("malformed overview is an error rather than an empty dashboard", async () => {
  (get as jest.Mock).mockResolvedValue({});
  renderDashboard();
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load your dashboard");
  expect(screen.queryByRole("button", { name: "Create your first class" })).not.toBeInTheDocument();
});

test("first class save and enrollment refresh dashboard counts and names without remounting", async () => {
  let current = employee();
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, rosterRevision: current.rosterRevision + 1, classes: [payload.classToUpdate] };
    return Promise.resolve({ data: current });
  });
  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "Create your first class" }));
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "Science" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period1" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  expect(await screen.findByText("Class created.")).toBeInTheDocument();
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.change(input, { target: { value: "Synthetic" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: /Synthetic Child/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  expect(await screen.findByText("Roster saved.")).toBeInTheDocument();
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.stringContaining("getByEmailList"), [student.studentEmail], expect.anything()));
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  expect(await screen.findByLabelText("Classroom counts")).toHaveTextContent("1 class · 1 student");
  await waitFor(() => expect(screen.getByLabelText("Overview students")).toHaveTextContent("Synthetic Child"));
  expect(axios.put).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ createOnly: false, expectedRosterRevision: 1 }), expect.anything());
});

test("removing the last enrollment clears names and counts and ignores a stale profile response", async () => {
  let resolveOld!: (value: any) => void;
  let current = employee([classItem]);
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.post as jest.Mock).mockReturnValueOnce(new Promise(resolve => { resolveOld = resolve; }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, rosterRevision: 1, classes: [payload.classToUpdate] };
    return Promise.resolve({ data: current });
  });
  renderDashboard();
  await screen.findByLabelText("Classroom counts");
  fireEvent.click(screen.getByRole("button", { name: "Edit classes" }));
  fireEvent.click(screen.getByRole("button", { name: "Remove" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));
  await screen.findByText("Roster saved.");
  await act(async () => { resolveOld({ data: [student] }); });
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  expect(await screen.findByLabelText("Classroom counts")).toHaveTextContent("1 class · 0 students");
  expect(screen.getByLabelText("Overview students")).toBeEmptyDOMElement();
});

test("student-name failures offer a read-only retry without losing saved class context", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: employee([classItem]) });
  (axios.post as jest.Mock).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: [student] });
  renderDashboard();
  expect(await screen.findByRole("alert")).toHaveTextContent("saved classes are unchanged");
  expect(screen.getByLabelText("Classroom counts")).toHaveTextContent("1 class · 1 student");
  fireEvent.click(screen.getByRole("button", { name: "Retry student names" }));
  await waitFor(() => expect(screen.getByLabelText("Overview students")).toHaveTextContent("Synthetic Child"));
  expect(get).toHaveBeenCalledTimes(1);
  expect(axios.put).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

test("deleting the only class restores the first-class action and clears dashboard counts", async () => {
  let current = employee([classItem]);
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.post as jest.Mock).mockImplementation(url => {
    if (url.includes("deleteClass")) {
      current = { ...current, classes: [], rosterRevision: 1 };
      return Promise.resolve({ data: current });
    }
    return Promise.resolve({ data: [student] });
  });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  try {
    renderDashboard();
    await screen.findByLabelText("Classroom counts");
    fireEvent.click(screen.getByRole("button", { name: "Edit classes" }));
    await screen.findByText(/Synthetic.*child@school.test/);
    fireEvent.click(screen.getByRole("button", { name: "Delete Class" }));
    await screen.findByText("Class deleted.");
    fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
    expect(await screen.findByLabelText("Classroom counts")).toHaveTextContent("0 classes · 0 students");
    expect(screen.getByRole("button", { name: "Create your first class" })).toBeInTheDocument();
    expect(screen.getByLabelText("Overview students")).toBeEmptyDOMElement();
  } finally { confirm.mockRestore(); }
});

test("desktop existing-student entry enrolls without creation and refreshes roster names and counts", async () => {
  let current = employee([{ ...classItem, classRoster: [] }]);
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, rosterRevision: 1, classes: [payload.classToUpdate] };
    return Promise.resolve({ data: current });
  });
  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "Enroll existing student" }));
  await waitFor(() => expect(screen.getByLabelText("Existing student")).toBeEnabled());
  fireEvent.change(screen.getByLabelText("Existing student"), { target: { value: student.studentEmail } });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByText("All set");
  expect(axios.post).not.toHaveBeenCalledWith(expect.stringContaining("newStudent"), expect.anything(), expect.anything());
  fireEvent.click(screen.getByRole("button", { name: "View my classes" }));
  expect(screen.getByLabelText("Class rosters")).toHaveTextContent(student.studentEmail);
  expect(screen.getByRole("button", { name: "Create and enroll new student" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  await waitFor(() => expect(screen.getByLabelText("Overview students")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Classroom counts")).toHaveTextContent("1 class · 1 student");
});

test("desktop new-student entry retries failed enrollment without recreating and refreshes the overview", async () => {
  let current = employee([{ ...classItem, classRoster: [] }]);
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.post as jest.Mock).mockImplementation(url => Promise.resolve({ data: url.includes("newStudent") ? { student } : [student] }));
  (axios.put as jest.Mock).mockRejectedValueOnce({ response: { status: 409 } }).mockImplementation((_, payload) => {
    current = { ...current, rosterRevision: 1, classes: [payload.classToUpdate] };
    return Promise.resolve({ data: current });
  });
  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "Create and enroll new student" }));
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: student.firstName } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: student.lastName } });
  fireEvent.change(screen.getByLabelText("Student email"), { target: { value: student.studentEmail } });
  fireEvent.change(screen.getByLabelText("Grade"), { target: { value: "8" } });
  await waitFor(() => expect(screen.getByRole("button", { name: "Add student to class" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  expect(screen.getByLabelText("Student email")).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry enrollment" }));
  await screen.findByText("All set");
  expect((axios.post as jest.Mock).mock.calls.filter(([url]) => url.includes("newStudent"))).toHaveLength(1);
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  await waitFor(() => expect(screen.getByLabelText("Overview students")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Classroom counts")).toHaveTextContent("1 class · 1 student");
});

test("Overview to Classes to Edit uses dedicated routes and preserves the shell through Back and Forward", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: employee([classItem]) });
  const open = jest.spyOn(window, "open");
  try {
    renderDashboard();
    await screen.findByLabelText("Overview students");
    const navigation = screen.getByRole("navigation");
    fireEvent.click(screen.getByRole("button", { name: "Classes", exact: true }));
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes");
    expect(screen.getByLabelText("Class rosters")).toBeInTheDocument();
    expect(screen.queryByLabelText("Overview students")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Edit Class Rosters" }));
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes/edit");
    expect(screen.getByRole("heading", { name: "Class roster" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Class rosters")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Classroom counts")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Student enrollment")).not.toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBe(navigation);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByLabelText("Class rosters")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Class roster" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    await screen.findByLabelText("Overview students");
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    await screen.findByLabelText("Class rosters");
    fireEvent.click(screen.getByRole("button", { name: "Forward" }));
    await screen.findByRole("heading", { name: "Class roster" });
    expect(screen.getByRole("navigation")).toBe(navigation);
    expect(open).not.toHaveBeenCalled();
  } finally { open.mockRestore(); }
});

test("a direct editor route loads teacher state without rendering Overview or its enrichment failure", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: employee([classItem]) });
  (axios.post as jest.Mock).mockRejectedValue({ response: { status: 403 } });
  renderDashboard("/dashboard/teacher/classes/edit");
  await screen.findByRole("heading", { name: "Class roster" });
  await waitFor(() => expect(axios.post).toHaveBeenCalled());
  expect(screen.getByRole("navigation")).toBeInTheDocument();
  expect(screen.queryByLabelText("Overview students")).not.toBeInTheDocument();
  expect(screen.queryByText(/We could not load your student names/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Submit" })).toBeEnabled();
});
