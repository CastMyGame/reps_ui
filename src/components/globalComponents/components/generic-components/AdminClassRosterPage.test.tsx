import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { api } from "src/utils/api/http";
import AdminClassRosterPage from "./AdminClassRosterPage";

jest.mock("src/utils/api/http", () => ({ api: { get: jest.fn() } }));
jest.mock("./classUpdate", () => ({ __esModule: true, default: ({ teacher }: any) => <h1>Class editor for {teacher.email}</h1> }));
function SwitchTeacher() {
  const navigate = useNavigate();
  return <button onClick={() => navigate("/dashboard/admin/classes/edit/b%40school.test")}>Next teacher</button>;
}
const mount = () => render(<MemoryRouter initialEntries={["/dashboard/admin/classes/edit/a%40school.test"]}><SwitchTeacher /><Routes><Route path="/dashboard/admin/classes/edit/:teacherEmail" element={<AdminClassRosterPage />} /></Routes></MemoryRouter>);
beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.setItem("role", "ADMIN");
  sessionStorage.setItem("email", "admin@school.test");
});

test("admin direct access uses the existing authorized employee endpoint", async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: { email: "a@school.test", classes: [] } });
  mount();
  expect(await screen.findByRole("heading", { name: "Class editor for a@school.test" })).toBeInTheDocument();
  expect(api.get).toHaveBeenCalledWith("/employees/v1/employees/email/a%40school.test");
});

test.each(["TEACHER", "STUDENT", "GUIDANCE", ""])("role %s cannot use the admin editor", role => {
  sessionStorage.setItem("role", role);
  mount();
  expect(screen.getByRole("alert")).toHaveTextContent("Only school administrators");
  expect(api.get).not.toHaveBeenCalled();
});

test("an admin authorization denial renders no teacher editor", async () => {
  (api.get as jest.Mock).mockRejectedValue({ response: { status: 403 } });
  mount();
  await screen.findByRole("alert");
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});

test("an old teacher response cannot replace the current routed teacher", async () => {
  let finish!: (value: any) => void;
  (api.get as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ data: { email: "b@school.test", classes: [] } });
  mount();
  await waitFor(() => expect(api.get).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("button", { name: "Next teacher" }));
  await screen.findByRole("heading", { name: "Class editor for b@school.test" });
  await act(async () => { finish({ data: { email: "a@school.test", classes: [] } }); });
  expect(screen.getByRole("heading", { name: "Class editor for b@school.test" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Class editor for a@school.test" })).not.toBeInTheDocument();
});

test("unmount while employee loading remains pending leaves the editor closed", async () => {
  let finish!: (value: any) => void;
  (api.get as jest.Mock).mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const view = mount();
  view.unmount();
  await act(async () => { finish({ data: { email: "a@school.test", classes: [] } }); });
  expect(screen.queryByRole("heading")).not.toBeInTheDocument();
});
