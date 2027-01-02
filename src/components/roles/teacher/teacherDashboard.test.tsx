import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import TeacherDashboard from "./teacherDashboard";
import { get } from "src/utils/api/api";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import ShoutOuts from "src/components/globalComponents/shoutOuts";
import { Employee, School } from "src/types/school";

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
jest.mock("src/components/globalComponents/EmailCapabilityIndicator", () => () => null);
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
  expect(screen.queryByRole("button", { name: "CREATE CLASS" })).not.toBeInTheDocument();
  await act(async () => { reject(new Error("offline")); });
  expect(screen.getByRole("alert")).toHaveTextContent("could not load your dashboard");
  expect(screen.queryByRole("button", { name: "CREATE CLASS" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Retry dashboard" }));
  expect(await screen.findByRole("heading", { name: "Let's get your classroom set up" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Enroll existing student" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Create and enroll new student" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "CREATE CLASS" }));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes/edit");
  expect(screen.getByLabelText("Class Name")).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
});

test("malformed overview is an error rather than an empty dashboard", async () => {
  (get as jest.Mock).mockResolvedValue({});
  renderDashboard();
  expect(await screen.findByRole("alert")).toHaveTextContent("could not load your dashboard");
  expect(screen.queryByRole("button", { name: "CREATE CLASS" })).not.toBeInTheDocument();
});

test("an incomplete classroom response does not present a confirmed-empty notice", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: { ...employee(), classes: undefined } });
  renderDashboard();
  await screen.findByLabelText("Overview students");
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
});

test("Classes with no valid class offers the class editor without enrollment shortcuts", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: employee() });
  renderDashboard("/dashboard/teacher/classes");
  expect(await screen.findByRole("button", { name: "Edit Class Rosters" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Enroll existing student" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Create and enroll new student" })).not.toBeInTheDocument();
});

test("the empty-roster action keeps the existing choice between multiple classes", async () => {
  const empty = { ...classItem, classRoster: [] };
  (get as jest.Mock).mockResolvedValue({ teacher: employee([empty, { ...empty, className: "History", classPeriod: "period2" }]) });
  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "ADD STUDENTS" }));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes");
  fireEvent.click(screen.getByRole("button", { name: "Enroll existing student" }));
  const select = await screen.findByRole("combobox", { name: "Class" });
  const science = await screen.findByRole("option", { name: "Science · Period 1" });
  const history = screen.getByRole("option", { name: "History · Period 2" }) as HTMLOptionElement;
  expect(science).toBeInTheDocument();
  fireEvent.change(select, { target: { value: history.value } });
  expect(select).toHaveValue(history.value);
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(true);
  try {
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes");
    fireEvent.click(screen.getByRole("button", { name: "Enroll existing student" }));
    expect(await screen.findByRole("option", { name: "History · Period 2", selected: true })).toBeInTheDocument();
    expect(axios.put).not.toHaveBeenCalled();
  } finally {
    confirm.mockRestore();
  }
});

test("first class save and enrollment refresh dashboard counts and names without remounting", async () => {
  let current = employee();
  (get as jest.Mock).mockImplementation(() => Promise.resolve({ teacher: current }));
  (axios.put as jest.Mock).mockImplementation((_, payload) => {
    current = { ...current, rosterRevision: current.rosterRevision + 1, classes: [payload.classToUpdate] };
    return Promise.resolve({ data: current });
  });
  renderDashboard();
  fireEvent.click(await screen.findByRole("button", { name: "CREATE CLASS" }));
  fireEvent.change(screen.getByLabelText("Class Name"), { target: { value: "Science" } });
  fireEvent.change(screen.getByLabelText("Class period"), { target: { value: "period1" } });
  fireEvent.click(screen.getByRole("button", { name: "Create Class" }));
  expect(await screen.findByText("Class created.")).toBeInTheDocument();
  const input = screen.getByLabelText("Select or Search for a Student");
  fireEvent.change(input, { target: { value: "Synthetic" } });
  fireEvent.keyDown(input, { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: /Synthetic Child/ }));
  fireEvent.click(screen.getByRole("button", { name: "Add Student" }));
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  expect(await screen.findByText("Roster saved.")).toBeInTheDocument();
  await waitFor(() => expect(axios.post).toHaveBeenCalledWith(expect.stringContaining("getByEmailList"), [student.studentEmail], expect.anything()));
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  expect(await screen.findByLabelText("Classroom counts")).toHaveTextContent("1 class · 1 student");
  expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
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
  fireEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByText("Roster saved.");
  await act(async () => { resolveOld({ data: [student] }); });
  fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
  expect(await screen.findByLabelText("Classroom counts")).toHaveTextContent("1 class · 0 students");
  expect(screen.getByRole("heading", { name: "Your classes are ready for students" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "CREATE CLASS" })).not.toBeInTheDocument();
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
    expect(screen.getByRole("button", { name: "CREATE CLASS" })).toBeInTheDocument();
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
  fireEvent.click(await screen.findByRole("button", { name: "ADD STUDENTS" }));
  fireEvent.click(screen.getByRole("button", { name: "Enroll existing student" }));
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
  fireEvent.click(await screen.findByRole("button", { name: "ADD STUDENTS" }));
  fireEvent.click(screen.getByRole("button", { name: "Create and enroll new student" }));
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
  expect(screen.getByRole("button", { name: "Save Roster" })).toBeEnabled();
});

test("leaving the roster editor returns to Classes and keeps the edited period for enrollment", async () => {
  const science = { ...classItem, classRoster: [] };
  const history = { ...science, className: "History", classPeriod: "period2" };
  (get as jest.Mock).mockResolvedValue({ teacher: employee([science, history]) });
  renderDashboard("/dashboard/teacher/classes/edit");
  const picker = await screen.findByLabelText("Select Class");
  const historyOption = screen.getByRole("option", { name: "History · Period 2" }) as HTMLOptionElement;
  fireEvent.change(picker, { target: { value: historyOption.value } });
  fireEvent.click(screen.getByRole("button", { name: "Back to Classes" }));
  expect(screen.getByLabelText("Current route")).toHaveTextContent("/dashboard/teacher/classes");
  fireEvent.click(screen.getByRole("button", { name: "Enroll existing student" }));
  expect(await screen.findByRole("option", { name: "History · Period 2", selected: true })).toBeInTheDocument();
  expect(axios.put).not.toHaveBeenCalled();
  expect(axios.post).not.toHaveBeenCalled();
});

test("Positive Behavior still collapses and expands while retaining the wallet", () => {
  render(<ShoutOuts data={{ teacher: { currency: 12 } as Employee, school: { currency: "Practice Points" } as School }} />);
  expect(screen.getByRole("table")).toBeInTheDocument();
  fireEvent.click(screen.getByText("-", { exact: true }));
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.getByText("Positive Behavior | Wallet: 12 Practice Points")).toBeInTheDocument();
  fireEvent.click(screen.getByText("+", { exact: true }));
  expect(screen.getByRole("table")).toBeInTheDocument();
});

test("teacher navigation retains account destinations, route actions and class context", () => {
  const { NavigationLoggedIn } = jest.requireActual("src/components/globalComponents/updatedLanding/navigation-loggedIn");
  const setPanelName = jest.fn();
  const setModalType = jest.fn();
  const toggleNotificationDrawer = jest.fn();
  sessionStorage.setItem("role", "TEACHER");
  try {
    render(<NavigationLoggedIn teacherPanel="classUpdate" whichDropdownOpen="student"
      setPanelName={setPanelName} setModalType={setModalType} toggleNotificationDrawer={toggleNotificationDrawer}
      setDropdown={jest.fn()} setLogin={jest.fn()} />);
    expect(screen.getByRole("navigation")).toHaveClass("teacher-navigation");
    const more = () => fireEvent.click(screen.getByRole("button", { name: "More" }));
    more();
    expect(screen.getByRole("link", { name: /gmail settings/i })).toHaveAttribute("href", "/account/gmail");
    expect(screen.getByRole("link", { name: /student access/i })).toHaveAttribute("href", "/account/student-access");
    expect(screen.getByRole("link", { name: /email status/i })).toHaveAttribute("href", "/account/notifications");
    expect(screen.getByRole("button", { name: "Classes", exact: true }).closest("li")).toHaveAttribute("aria-current", "location");
    fireEvent.click(screen.getByRole("button", { name: "Classes" }));
    fireEvent.click(screen.getByRole("button", { name: "Edit Class Rosters" }));
    expect(setPanelName).toHaveBeenLastCalledWith("classUpdate");
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(setPanelName).toHaveBeenLastCalledWith("overview");
    more();
    fireEvent.click(screen.getByRole("button", { name: "Assignment Templates" }));
    expect(setPanelName).toHaveBeenLastCalledWith("assignmentTemplates");
    fireEvent.click(screen.getByRole("button", { name: "My Tasks" }));
    expect(setPanelName).toHaveBeenLastCalledWith("levelThree");
    more();
    fireEvent.click(screen.getByRole("button", { name: "Contact Us" }));
    expect(setModalType).toHaveBeenCalledWith("contact");
    more();
    fireEvent.click(screen.getByRole("button", { name: "Detention/ISS List" }));
    expect(toggleNotificationDrawer).toHaveBeenCalledWith(true);
  } finally {
    sessionStorage.removeItem("role");
  }
});
