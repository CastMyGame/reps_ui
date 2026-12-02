import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AdminDashboard from "./adminDashboard";
import { get } from "src/utils/api/api";

jest.mock("src/utils/api/api", () => ({ get: jest.fn(), handleLogout: jest.fn() }));
jest.mock("src/components/globalComponents/updatedLanding/navigation-admin", () => ({
  NavigationAdmin: ({ setPanelName }: any) => <nav aria-label="Admin navigation">
    <button onClick={() => setPanelName("overview")}>Overview</button>
    <button onClick={() => setPanelName("student")}>Classes</button>
    <button onClick={() => setPanelName("classUpdate")}>Edit Class Rosters</button>
  </nav>,
}));
jest.mock("./adminOverview", () => () => <h1>Admin Overview content</h1>);
jest.mock("./adminTeacherPanel", () => () => null);
jest.mock("src/components/roles/teacher/teacherStudentPanel", () => () => <h1>School classes content</h1>);
jest.mock("src/components/globalComponents/users/SchoolAccountManagement", () => ({ __esModule: true, default: ({ onManageClasses }: any) => <section aria-label="Teacher selector"><button onClick={() => onManageClasses({ email: "teacher@school.test" })}>Manage teacher classes</button></section> }));
jest.mock("src/components/globalComponents/components/generic-components/AdminClassRosterPage", () => {
  const { useParams } = jest.requireActual("react-router-dom");
  return { __esModule: true, default: function MockAdminEditor() { return <h1>Editor for {useParams().teacherEmail}</h1>; } };
});
jest.mock("src/components/globalComponents/referrals/createPunishmentPanel", () => () => null);
jest.mock("src/components/globalComponents/users/createNewStudentPanel", () => () => null);
jest.mock("src/components/globalComponents/issWidget", () => () => null);
jest.mock("src/components/globalComponents/detentionWidget", () => () => null);
jest.mock("src/components/globalComponents/referrals/globalPunishmentPanel", () => () => null);
jest.mock("src/components/globalComponents/referrals/globalArchivedPunishmentPanel", () => () => null);
jest.mock("src/utils/AssignmentManager", () => () => null);
jest.mock("src/components/globalComponents/users/addTeacherForm", () => () => null);
jest.mock("src/components/roles/student/LoadingWheelPanel", () => () => <p>Loading</p>);
jest.mock("src/security/contactUsModal", () => ({ ContactUsModal: () => null }));
jest.mock("src/components/globalComponents/spendPage/spend-page", () => () => null);
jest.mock("src/components/globalComponents/referrals/createOfficeReferral", () => () => null);
jest.mock("src/components/globalComponents/users/editStudentPanel", () => () => null);

function HistoryControls() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  return <><output aria-label="Route">{pathname}</output><button onClick={() => navigate(-1)}>Back</button><button onClick={() => navigate(1)}>Forward</button></>;
}
const mount = (path = "/dashboard/admin") => render(<MemoryRouter initialEntries={[path]}><HistoryControls /><Routes><Route path="/dashboard/admin/*" element={<AdminDashboard />} /></Routes></MemoryRouter>);
beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.setItem("Authorization", "synthetic-admin-token");
  (get as jest.Mock).mockResolvedValue({ teachers: [] });
});

test("admin navigation uses separate content routes and keeps its shell through history", async () => {
  mount();
  await screen.findByRole("heading", { name: "Admin Overview content" });
  const shell = screen.getByRole("navigation");
  fireEvent.click(screen.getByRole("button", { name: "Classes", exact: true }));
  expect(screen.getByLabelText("Route")).toHaveTextContent("/dashboard/admin/classes");
  expect(screen.getByRole("heading", { name: "School classes content" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Admin Overview content" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Edit Class Rosters" }));
  fireEvent.click(screen.getByRole("button", { name: "Manage teacher classes" }));
  expect(screen.getByLabelText("Route")).toHaveTextContent("/dashboard/admin/classes/edit/teacher%40school.test");
  expect(screen.getByRole("heading", { name: "Editor for teacher@school.test" })).toBeInTheDocument();
  expect(screen.queryByLabelText("Teacher selector")).not.toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Admin Overview content" })).not.toBeInTheDocument();
  expect(screen.getByRole("navigation")).toBe(shell);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByLabelText("Teacher selector")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Forward" }));
  expect(screen.getByRole("heading", { name: "Editor for teacher@school.test" })).toBeInTheDocument();
});

test("a deep admin class-editor route restores without mounting Overview", async () => {
  let finish!: (value: any) => void;
  (get as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  mount("/dashboard/admin/classes/edit/teacher%40school.test");
  expect(screen.getByRole("heading", { name: "Editor for teacher@school.test" })).toBeInTheDocument();
  expect(screen.getByRole("navigation")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Admin Overview content" })).not.toBeInTheDocument();
  await act(async () => { finish({ teachers: [] }); });
  expect(screen.getByRole("main", { name: "Administrator workspace" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Admin Overview content" })).not.toBeInTheDocument();
});
