import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import AssignmentStaffReview from "./AssignmentStaffReview";
import { loadAssignment, changeAssignment, assignmentError } from "../../../utils/api/assignmentLifecycle";
import { api } from "../../../utils/api/http";
jest.mock("../../../utils/api/assignmentLifecycle");jest.mock("../../../utils/api/http",()=>({api:{get:jest.fn()}}));
const load=loadAssignment as jest.Mock, change=changeAssignment as jest.Mock;
function fixture(){return {caseId:"case",caseStatus:"PENDING",available:true,recoveryRequired:false,work:{version:2,state:"SUBMITTED",answers:{q1:{text:"Student response"}},submissions:[],template:{questions:[{id:"q1",prompt:"Reflect"}]}}};}
beforeEach(()=>{
  jest.clearAllMocks();Object.defineProperty(window,"crypto",{configurable:true,value:{randomUUID:()=>"11111111-1111-4111-8111-111111111111"}});
  load.mockResolvedValue(fixture());(api.get as jest.Mock).mockImplementation(async (url: string) => ({data: url.endsWith("capabilities")
    ? {customAuthoringEnabled: false}
    : [{id:"original",active:true,infractionName:"Horseplay",level:1,createdBySystem:true}, {id:"custom",active:true,name:"Custom template",infractionName:"Horseplay",level:1}]}));
  (assignmentError as jest.Mock).mockImplementation(jest.requireActual("../../../utils/api/assignmentLifecycle").assignmentError);
});
test("staff sees answers and must give rejection feedback",async()=>{
  change.mockResolvedValue(fixture());const saved=jest.fn();render(<AssignmentStaffReview id="case" onClose={jest.fn()} onSaved={saved} />);
  expect(await screen.findByText("Student response")).toBeInTheDocument();const reject=screen.getByRole("button",{name:"Request revision"});expect(reject).toBeDisabled();
  fireEvent.change(screen.getByLabelText("Feedback to student (optional)"),{target:{value:"Explain the impact"}});fireEvent.click(reject);
  await waitFor(()=>expect(change).toHaveBeenCalledWith("case","review",expect.objectContaining({version:2,decision:"REJECT",feedback:"Explain the impact"})));
  await waitFor(()=>expect(saved).toHaveBeenCalledTimes(1));expect(screen.getByRole("status")).toHaveTextContent("Notification delivery is tracked separately");
});
test("authorization denial never claims review success",async()=>{
  change.mockRejectedValue({response:{status:403}});const saved=jest.fn();render(<AssignmentStaffReview id="case" onClose={jest.fn()} onSaved={saved} />);
  fireEvent.click(await screen.findByRole("button",{name:"Accept and close assignment"}));
  expect(await screen.findByRole("alert")).toHaveTextContent("permission");expect(saved).not.toHaveBeenCalled();expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
test("legacy recovery requires intended template, reason, and explicit staff confirmation",async()=>{
  const view:any=fixture();view.available=false;view.recovery={category:"Horseplay",level:"1",releaseId:"reps:curriculum:test:HP1"};view.recoveryRequired=true;view.caseStatus="OPEN";view.work={version:0,state:"UNAVAILABLE",answers:{},submissions:[],unavailableReason:"Legacy progress needs staff recovery"};load.mockResolvedValue(view);change.mockResolvedValue(view);
  render(<AssignmentStaffReview id="case" onClose={jest.fn()} onSaved={jest.fn()} />);const attach=await screen.findByRole("button",{name:"Attach assignment"});expect(attach).toBeDisabled();
  await screen.findByRole("option",{name:/Horseplay/});fireEvent.change(screen.getByLabelText("Template"),{target:{value:"original"}});
  expect(screen.queryByRole("option",{name:/Custom template/})).not.toBeInTheDocument();
  expect(screen.getByRole("option",{name:/Active REPS curriculum/})).toHaveValue("reps:curriculum:test:HP1");
  expect(screen.getByText(/starts a fresh attempt/)).toBeVisible();
  fireEvent.click(screen.getByRole("checkbox"));expect(attach).toBeDisabled();fireEvent.change(screen.getByLabelText("Recovery explanation"),{target:{value:"Confirmed with student and teacher"}});fireEvent.click(attach);
  await waitFor(()=>expect(change).toHaveBeenCalledWith("case","bind",expect.objectContaining({templateId:"original",confirmRestart:true,feedback:"Confirmed with student and teacher"})));
  await screen.findByRole("status");
});

test("Level 4 approval records the reviewer without claiming office closure", async () => {
  const view: any = fixture();
  view.work.template.level = 4;
  load.mockResolvedValue(view);
  change.mockResolvedValue({...view, caseStatus: "CLOSED", work: {...view.work, state: "COMPLETED",
    submissions: [{id:"s", reviewer:"admin@example.test", reviewedAt:"2026-12-22T12:00:00Z", outcome:"ACCEPTED"}]}});
  render(<AssignmentStaffReview id="case" onClose={jest.fn()} onSaved={jest.fn()} />);
  fireEvent.click(await screen.findByRole("button", {name:"Approve reflection"}));
  expect(await screen.findByText(/ACCEPTED.*admin@example.test/)).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Office closure requires approval");
  expect(change).toHaveBeenCalledWith("case","review",expect.objectContaining({decision:"ACCEPT",feedback:""}));
});

test("history with no snapshot never borrows wording from the replacement",async()=>{
  const view:any=fixture();
  view.work.submissions=[{id:"prior",outcome:"RECOVERED_DRAFT",answers:{q1:{text:"Original response"}}}];
  load.mockResolvedValue(view);
  render(<AssignmentStaffReview id="case" onClose={jest.fn()} onSaved={jest.fn()} />);
  expect(await screen.findByText(/Original question wording unavailable/)).toBeInTheDocument();
  expect(screen.getByText("q1: Original response")).toBeInTheDocument();
  expect(screen.queryByText("Reflect: Original response")).toBeNull();
});
