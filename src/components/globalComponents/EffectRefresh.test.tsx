import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { get } from "../../utils/api/api";
import { StudentDetailsModal } from "./components/modals/studentDetailsModal";
import GlobalPunishmentPanel from "./referrals/globalPunishmentPanel";
import TrackedBehaviorPanel from "./trackedBehaviorPanel";
import SendResourcesComponent from "./modals/resources/resources";

jest.mock("axios");
jest.mock("../../utils/api/api", () => ({ get: jest.fn() }));
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("./modals/notes/notes", () => () => null);
jest.mock("./modals/requestModal/guidanceRequestModal", () => () => null);

beforeEach(() => {
  jest.clearAllMocks();
  sessionStorage.clear();
  (axios.get as jest.Mock).mockResolvedValue({ data: [] });
  (axios.post as jest.Mock).mockResolvedValue({ data: [] });
});

test("student details refresh for the selected student and after a notes update", async () => {
  (get as jest.Mock).mockImplementation((url: string) => Promise.resolve(url.startsWith("punish/") ? [] : {
    studentIdNumber: url.endsWith("first@school.test") ? "first-student" : "second-student",
    firstName: "Synthetic", lastName: "Student", notesArray: [],
  }));
  const close = jest.fn();
  const view = render(<StudentDetailsModal studentEmail="first@school.test" setDisplayModal={close} />);
  await screen.findByText("ID: first-student");
  expect(get).toHaveBeenCalledTimes(2);
  view.rerender(<StudentDetailsModal studentEmail="second@school.test" setDisplayModal={close} />);
  await screen.findByText("ID: second-student");
  expect(get).toHaveBeenCalledTimes(4);
  expect(get).toHaveBeenCalledWith("punish/v1/student/punishments/second@school.test");
  fireEvent.click(screen.getByRole("button", { name: "Notes" }));
  await waitFor(() => expect(get).toHaveBeenCalledTimes(6));
  expect(get).toHaveBeenLastCalledWith("student/v1/email/second@school.test");
});

test("punishment loading stays stable across rerenders and refreshes when the role changes", async () => {
  const view = render(<GlobalPunishmentPanel roleType="teacher" />);
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
  view.rerender(<GlobalPunishmentPanel roleType="teacher" />);
  expect(axios.get).toHaveBeenCalledTimes(2);
  view.rerender(<GlobalPunishmentPanel roleType="admin" />);
  await waitFor(() => expect(axios.get).toHaveBeenCalledTimes(4));
  await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
});

test("tracked-behavior loading stays stable and follows an updated class roster", async () => {
  const back = jest.fn();
  const data: any = { teacher: { classes: [{ className: "Math", classPeriod: "period1", classRoster: ["first@school.test"] }] } };
  const view = render(<TrackedBehaviorPanel data={data} setPanelName={back} />);
  await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
  view.rerender(<TrackedBehaviorPanel data={data} setPanelName={back} />);
  expect(axios.post).toHaveBeenCalledTimes(1);
  const updated: any = { teacher: { classes: [{ ...data.teacher.classes[0], classRoster: ["second@school.test"] }] } };
  view.rerender(<TrackedBehaviorPanel data={updated} setPanelName={back} />);
  await waitFor(() => expect(axios.post).toHaveBeenCalledTimes(2));
  expect(axios.post).toHaveBeenLastCalledWith(expect.stringContaining("getByEmailList"), ["second@school.test"], expect.anything());
  await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
});

test("the static resource list still filters and retains selections", () => {
  render(<SendResourcesComponent activeTask="synthetic-task" setDisplayModal={jest.fn()} setUpdatePage={jest.fn()} />);
  expect(screen.getAllByRole("checkbox")).toHaveLength(10);
  fireEvent.click(screen.getByLabelText("Homework Help"));
  fireEvent.change(screen.getByPlaceholderText(/search\.\.\./), { target: { value: "homework_help" } });
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
  expect(screen.getByLabelText("Homework Help")).toBeChecked();
  fireEvent.change(screen.getByPlaceholderText(/search\.\.\./), { target: { value: "" } });
  expect(screen.getAllByRole("checkbox")).toHaveLength(10);
  expect(screen.getByLabelText("Homework Help")).toBeChecked();
  expect(axios.put).not.toHaveBeenCalled();
});
