import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { api } from "src/utils/api/http";
import OfficeReviewDialog from "./OfficeReviewDialog";

jest.mock("src/utils/api/http", () => ({api: {get: jest.fn(), post: jest.fn()}}));

beforeEach(() => jest.clearAllMocks());

test("keeps incident, review and office action separate", async () => {
  (api.get as jest.Mock).mockResolvedValueOnce({ data: {
    studentEmail: "student@example.test", teacherEmail: "author@example.test", status: "OPEN",
    incident: "Original incident", level: "4", infraction: "Dress Code", history: [
      { level: "3", incident: "Prior incident", resolution: "Staff conference" }
    ], reflectionStatus: "COMPLETED", reviews: [{ reviewer: "author@example.test", outcome: "ACCEPTED",
      reviewedAt: "2026-12-22T12:00:00Z", feedback: "Feedback from teacher" }]
  }});
  (api.post as jest.Mock).mockResolvedValue({data:{officeReferral:{officeReferralId:"office", status:"CLOSED"}}});
  (api.get as jest.Mock).mockResolvedValue({data:{status:"CLOSED", remediation:"Office action"}});
  const onClosed = jest.fn();
  render(<OfficeReviewDialog id="office" dismiss={jest.fn()} onClosed={onClosed} />);
  expect(await screen.findByText("Original incident")).toBeVisible();
  expect(screen.getByText(/Staff conference/)).toBeVisible();
  expect(screen.getByText(/Feedback from teacher/)).toBeVisible();
  const close = screen.getByRole("button", {name:"Close Referral"});
  expect(close).toBeDisabled();
  fireEvent.change(screen.getByRole("textbox"), {target:{value:"Office action"}});
  fireEvent.click(close);
  await waitFor(() => expect(onClosed).toHaveBeenCalled());
  expect(api.post).toHaveBeenCalledWith("/officeReferral/v1/closeId", {id:"office", comment:"Office action"});
});

test("preserves notes on failure and requires persisted remediation before dismissal", async () => {
  const onClosed = jest.fn();
  (api.get as jest.Mock).mockResolvedValueOnce({data:{status:"OPEN"}})
    .mockResolvedValueOnce({data:{status:"CLOSED", remediation:"Different note"}});
  (api.post as jest.Mock).mockRejectedValueOnce(new Error("Offline"))
    .mockResolvedValueOnce({data:{officeReferral:{officeReferralId:"office",status:"CLOSED"}}});
  render(<OfficeReviewDialog id="office" dismiss={jest.fn()} onClosed={onClosed} />);
  const field = await screen.findByRole("textbox");
  fireEvent.change(field,{target:{value:"Keep these notes"}});
  const close = screen.getByRole("button",{name:"Close Referral"});
  fireEvent.click(close);
  await screen.findByText(/Could not confirm closure/);
  expect(field).toHaveValue("Keep these notes");
  fireEvent.click(close);
  await screen.findByText(/does not match/);
  expect(field).toHaveValue("Keep these notes");
  expect(onClosed).not.toHaveBeenCalled();
});

test("closed direct referrals are read only and do not infer history", async () => {
  (api.get as jest.Mock).mockResolvedValue({ data: {status:"CLOSED", incident:"Direct incident", remediation:"Office action"}});
  render(<OfficeReviewDialog id="direct" dismiss={jest.fn()} onClosed={jest.fn()} />);
  expect(await screen.findByText("Direct incident")).toBeVisible();
  expect(screen.getByText(/Office action/)).toBeVisible();
  expect(screen.getByText(/No linked intervention/)).toBeVisible();
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByText(/Level 4/)).toBeNull();
});

test("authorization failure never exposes a close action", async () => {
  (api.get as jest.Mock).mockRejectedValue({response:{status:403}});
  render(<OfficeReviewDialog id="denied" dismiss={jest.fn()} onClosed={jest.fn()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent("could not be loaded");
  expect(screen.queryByRole("button", {name:"Close Referral"})).toBeNull();
});

test("allows incident inspection and reflection review while closure is blocked", async () => {
  (api.get as jest.Mock).mockResolvedValue({data: {status:"OPEN", incident:"Incident before approval",
    reflectionCaseId:"case", reflectionStatus:"SUBMITTED", closureBlock:"Approval required"}});
  render(<OfficeReviewDialog id="office" dismiss={jest.fn()} onClosed={jest.fn()} />);
  expect(await screen.findByText("Incident before approval")).toBeVisible();
  expect(screen.getByText("Approval required")).toBeVisible();
  expect(screen.getByRole("button",{name:"Review reflection"})).toBeEnabled();
  expect(screen.getByRole("button",{name:"Close Referral"})).toBeDisabled();
  expect(screen.queryByRole("textbox")).toBeNull();
});
