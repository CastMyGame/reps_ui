import { StrictMode } from "react";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import { get } from "../../../utils/api/api";
import MobileTeacherHome from "./MobileTeacherHome";
import MobileTeacherClasses from "./MobileTeacherClasses";

jest.mock("axios");
jest.mock("../../../utils/api/api", () => ({ get: jest.fn() }));
jest.mock("../../../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("../../globalComponents/EmailCapabilityIndicator", () => () => null);
jest.mock("./MobileTeacherShell", () => ({ __esModule: true, default: ({ children }: any) => <main>{children}</main> }));
const teacher = (classes: any[] = []) => ({ email: "teacher@school.test", firstName: "Teacher", rosterRevision: 0, classes });
beforeEach(() => jest.resetAllMocks());

test("dashboard effect replay invalidates the earlier overview request", async () => {
  let finish!: (response: any) => void;
  (get as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue({ teacher: teacher() });
  render(<StrictMode><MemoryRouter><MobileTeacherHome /></MemoryRouter></StrictMode>);
  await screen.findByRole("button", { name: "Create your first class" });
  await act(async () => { finish({ teacher: teacher([{ className: "Math", classPeriod: "period1", classRoster: [] }]) }); });
  expect(screen.getByRole("button", { name: "Create your first class" })).toBeInTheDocument();
  expect(get).toHaveBeenCalledTimes(2);
});

test("classes effect replay discards the earlier overview before loading its roster", async () => {
  let finish!: (response: any) => void;
  (get as jest.Mock).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue({ teacher: teacher() });
  render(<StrictMode><MemoryRouter><MobileTeacherClasses /></MemoryRouter></StrictMode>);
  await screen.findByRole("button", { name: "Create your first class" });
  await act(async () => { finish({ teacher: teacher([{ className: "Math", classPeriod: "period1", classRoster: ["child@school.test"] }]) }); });
  expect(screen.getByRole("button", { name: "Create your first class" })).toBeInTheDocument();
  expect(axios.post).not.toHaveBeenCalled();
  expect(get).toHaveBeenCalledTimes(2);
});
