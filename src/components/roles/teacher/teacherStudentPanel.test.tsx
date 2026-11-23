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
  await act(async () => {});
});

test("roster refresh selects a remaining class and clears removed students", async () => {
  const view = render(<TeacherStudentPanel data={overview([math, science])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
  expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(math));
  view.rerender(<TeacherStudentPanel data={overview([science])} setPanelName={jest.fn()} />);
  await waitFor(() => expect(screen.getByLabelText("Select Class:")).toHaveValue(classKey(science)));
  expect(screen.getByLabelText("Roster names")).toBeEmptyDOMElement();
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("roster load failure can retry and clears its error after names load", async () => {
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  (axios.post as jest.Mock).mockRejectedValueOnce(new Error("offline")).mockResolvedValue({ data: [student] });
  try {
    render(<TeacherStudentPanel data={overview([math])} setPanelName={jest.fn()} />);
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Retry roster" }));
    await waitFor(() => expect(screen.getByLabelText("Roster names")).toHaveTextContent("Synthetic Child"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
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
