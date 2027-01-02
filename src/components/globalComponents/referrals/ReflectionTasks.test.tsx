import { fireEvent, render, screen } from "@testing-library/react";
import { api } from "../../../utils/api/http";
import ReflectionTasks from "./ReflectionTasks";

jest.mock("../../../utils/api/http", () => ({ api: { get: jest.fn() } }));
jest.mock("../../../forms/ViolationPage", () => () => null);
jest.mock("./AssignmentStaffReview", () => () => null);

test("only active submissions count and closed exceptions are confined to history", async () => {
  const task = { punishmentId:"1", officeId:"old", studentEmail:"old@example.test",
    officeStatus:"CLOSED", state:"SUBMITTED", historicalException:true };
  (api.get as jest.Mock).mockImplementation((path:string) => Promise.resolve({ data:
    path.includes("?history") ? [task] : [task,
      {...task,punishmentId:"2",officeStatus:"OPEN",state:"COMPLETED",studentEmail:"approved@example.test"},
      {...task,punishmentId:"3",officeStatus:"OPEN",studentEmail:"ready@example.test"}] }));
  const count = jest.fn();
  render(<ReflectionTasks onCount={count} />);
  expect(await screen.findByText(/1 to review/)).toBeVisible();
  expect(count).toHaveBeenCalledWith(1);
  expect(screen.queryByText(/old@example/)).toBeNull();
  expect(screen.getAllByRole("article")[0]).toHaveTextContent("ready@example");
  expect(screen.getByText(/Awaiting administrator closure/)).toBeVisible();
  fireEvent.click(screen.getByText("Reflection history"));
  expect(await screen.findByText(/Closed without approval/)).toBeVisible();
});

test("optional offers remain available after office closure without adding required work", async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: [{ punishmentId:"offer", officeId:"done", optional:true,
    studentEmail:"student@example.test", officeStatus:"CLOSED", state:"OFFERED", version:0 }] });
  const count = jest.fn();
  render(<ReflectionTasks student onCount={count} />);
  expect(await screen.findByText("Accept reflection")).toBeVisible();
  expect(screen.getByText("Decline reflection")).toBeVisible();
  expect(count).toHaveBeenCalledWith(0);
  expect(screen.queryByText("Dismiss unstarted offer")).toBeNull();
});

test("optional submissions remain reviewable after office closure", async () => {
  (api.get as jest.Mock).mockResolvedValue({data:[{punishmentId:"submitted",officeId:"closed",
    optional:true,officeStatus:"CLOSED",state:"SUBMITTED",version:2}]});
  render(<ReflectionTasks />);
  expect(await screen.findByText("Review reflection")).toBeVisible();
  expect(screen.queryByText("Dismiss unstarted offer")).toBeNull();
});
