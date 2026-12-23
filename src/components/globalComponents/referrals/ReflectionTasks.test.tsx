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
  render(<ReflectionTasks />);
  expect(await screen.findByText(/1 to review/)).toBeVisible();
  expect(screen.queryByText(/old@example/)).toBeNull();
  expect(screen.getAllByRole("article")[0]).toHaveTextContent("ready@example");
  expect(screen.getByText(/Awaiting administrator closure/)).toBeVisible();
  fireEvent.click(screen.getByText("Reflection history"));
  expect(await screen.findByText(/Closed without approval/)).toBeVisible();
});
