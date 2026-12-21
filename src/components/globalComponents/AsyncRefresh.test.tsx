import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import { get } from "../../utils/api/api";
import { StudentDetailsModal } from "./components/modals/studentDetailsModal";
import TrackedBehaviorPanel from "./trackedBehaviorPanel";
import GlobalPunishmentPanel from "./referrals/globalPunishmentPanel";

jest.mock("axios");
jest.mock("../../utils/api/api", () => ({ get: jest.fn() }));
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
jest.mock("./modals/notes/notes", () => () => null);
jest.mock("./modals/requestModal/guidanceRequestModal", () => () => null);

function deferred() {
  let resolve!: (value: any) => void;
  let reject!: (reason: any) => void;
  const promise = new Promise<any>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function profile(name: string) {
  return { studentIdNumber: name, firstName: name, lastName: "Student", notesArray: [] };
}
function history(name: string) {
  return [{ infractionName: `${name} history`, timeCreated: "2026-11-25", infractionDescription: [name], status: "OPEN" }];
}
const first = { studentEmail: "first@school.test", firstName: "First", lastName: "Student" };
const second = { studentEmail: "second@school.test", firstName: "Second", lastName: "Student" };
function overview(student = first): any {
  return { teacher: { classes: [{ className: "Math", classPeriod: "period1", classRoster: [student.studentEmail] }] } };
}
function types(name: string) {
  return [{ code: name, displayName: name, consequences: ["WARNING"] }];
}
function punishment(name: string, teacherEmail = "teacher@school.test") {
  return { studentFirstName: name, studentLastName: "Student", punishment: {
    punishmentId: name, infractionName: "Behavioral Concern", infractionDescription: [name + " description"],
    infractionLevel: "1", timeCreated: "2026-11-25T12:00:00Z", status: "OPEN", teacherEmail,
  } };
}
function queueStudentReads(oldDetails: ReturnType<typeof deferred>, oldHistory: ReturnType<typeof deferred>,
  newDetails: ReturnType<typeof deferred>, newHistory: ReturnType<typeof deferred>) {
  (get as jest.Mock).mockImplementation((url: string) => {
    const older = url.endsWith(first.studentEmail);
    return url.startsWith("punish/") ? (older ? oldHistory.promise : newHistory.promise) :
      (older ? oldDetails.promise : newDetails.promise);
  });
}
function queuePunishmentReads(older: ReturnType<typeof deferred>, newer: ReturnType<typeof deferred>) {
  (axios.get as jest.Mock).mockImplementationOnce(() => older.promise)
    .mockResolvedValueOnce({ data: [] })
    .mockImplementationOnce(() => newer.promise)
    .mockResolvedValueOnce({ data: [] });
}
async function openRoster(student = first) {
  fireEvent.click(await screen.findByRole("button", { name: /Math.*Period: period1/ }));
  return screen.findByRole("button", { name: new RegExp(student.studentEmail) });
}
async function openTypes() {
  fireEvent.click(await openRoster());
  fireEvent.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByText("Select Tracked Behavior");
}

beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.clear();
  sessionStorage.setItem("email", "teacher@school.test");
  sessionStorage.setItem("Authorization", "synthetic-first");
  (axios.get as jest.Mock).mockResolvedValue({ data: types("Current behavior") });
  (axios.post as jest.Mock).mockResolvedValue({ data: [first] });
});
afterEach(() => jest.restoreAllMocks());

describe("student detail and history requests", () => {
  test.each(["success", "failure"])("late earlier %s cannot replace a newer student's details or history", async outcome => {
    const a = deferred(), ah = deferred(), b = deferred(), bh = deferred();
    queueStudentReads(a, ah, b, bh);
    const view = render(<StudentDetailsModal studentEmail={first.studentEmail} setDisplayModal={jest.fn()} />);
    view.rerender(<StudentDetailsModal studentEmail={second.studentEmail} setDisplayModal={jest.fn()} />);
    await act(async () => { b.resolve(profile("Newer")); bh.resolve(history("Newer")); });
    expect(screen.getByText("ID: Newer")).toBeInTheDocument();
    expect(screen.getByText("Newer history")).toBeInTheDocument();
    const error = jest.spyOn(console, "error");
    await act(async () => {
      if (outcome === "success") { a.resolve(profile("Older")); ah.resolve(history("Older")); }
      else { a.reject(new Error("older details")); ah.reject(new Error("older history")); }
    });
    expect(screen.getByText("ID: Newer")).toBeInTheDocument();
    expect(screen.getByText("Newer history")).toBeInTheDocument();
    expect(screen.queryByText("Older history")).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });

  test("a notes refresh supersedes pending reads for the same student", async () => {
    const a = deferred(), ah = deferred();
    (get as jest.Mock).mockReturnValueOnce(ah.promise).mockReturnValueOnce(a.promise)
      .mockResolvedValueOnce(history("Refreshed")).mockResolvedValueOnce(profile("Refreshed"));
    render(<StudentDetailsModal studentEmail={first.studentEmail} setDisplayModal={jest.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    await screen.findByText("ID: Refreshed");
    await act(async () => { a.resolve(profile("Older")); ah.resolve(history("Older")); });
    expect(screen.getByText("ID: Refreshed")).toBeInTheDocument();
    expect(screen.getByText("Refreshed history")).toBeInTheDocument();
    expect(screen.queryByText("Older history")).not.toBeInTheDocument();
  });

  test("current failures preserve existing details and history", async () => {
    (get as jest.Mock).mockResolvedValueOnce(history("Saved")).mockResolvedValueOnce(profile("Saved"));
    render(<StudentDetailsModal studentEmail={first.studentEmail} setDisplayModal={jest.fn()} />);
    await screen.findByText("ID: Saved");
    const failure = new Error("current offline");
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    (get as jest.Mock).mockRejectedValue(failure);
    fireEvent.click(screen.getByRole("button", { name: "Notes" }));
    await waitFor(() => expect(error).toHaveBeenCalledWith("Error Fetching Data: ", failure));
    expect(screen.getByText("ID: Saved")).toBeInTheDocument();
    expect(screen.getByText("Saved history")).toBeInTheDocument();
  });

  test("unmount invalidates pending reads without affecting a new instance", async () => {
    const a = deferred(), ah = deferred();
    (get as jest.Mock).mockReturnValueOnce(ah.promise).mockReturnValueOnce(a.promise);
    const view = render(<StudentDetailsModal studentEmail={first.studentEmail} setDisplayModal={jest.fn()} />);
    view.unmount();
    (get as jest.Mock).mockResolvedValueOnce(history("Remounted")).mockResolvedValueOnce(profile("Remounted"));
    render(<StudentDetailsModal studentEmail={second.studentEmail} setDisplayModal={jest.fn()} />);
    await screen.findByText("ID: Remounted");
    const error = jest.spyOn(console, "error");
    await act(async () => { a.resolve(profile("Unmounted")); ah.reject(new Error("unmounted history")); });
    expect(screen.getByText("ID: Remounted")).toBeInTheDocument();
    expect(screen.getByText("Remounted history")).toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("tracked roster and behavior-type requests", () => {
  test.each(["success", "failure"])("late roster %s cannot replace or clear the refreshed visible roster", async outcome => {
    const a = deferred(), b = deferred();
    (axios.post as jest.Mock).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const back = jest.fn();
    const view = render(<TrackedBehaviorPanel data={overview()} setPanelName={back} />);
    view.rerender(<TrackedBehaviorPanel data={overview(second)} setPanelName={back} />);
    await act(async () => { b.resolve({ data: [second] }); });
    await openRoster(second);
    const error = jest.spyOn(console, "error");
    await act(async () => {
      if (outcome === "success") a.resolve({ data: [first] });
      else a.reject(new Error("older roster"));
    });
    expect(screen.getByRole("button", { name: new RegExp(second.studentEmail) })).toBeInTheDocument();
    expect(screen.queryByText("Failed to load students")).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });

  test.each(["success", "failure"])("an older roster %s/finally cannot end a newer loading indicator", async outcome => {
    const a = deferred(), b = deferred();
    (axios.post as jest.Mock).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const view = render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    view.rerender(<TrackedBehaviorPanel data={overview(second)} setPanelName={jest.fn()} />);
    await act(async () => {
      if (outcome === "success") a.resolve({ data: [first] });
      else a.reject(new Error("older roster"));
    });
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByText("Select Your Class")).not.toBeInTheDocument();
    await act(async () => { b.resolve({ data: [second] }); });
    await openRoster(second);
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  test("sequential roster refreshes display new students without reloading the behavior catalog", async () => {
    const data = overview();
    const view = render(<TrackedBehaviorPanel data={data} setPanelName={jest.fn()} />);
    await openRoster();
    (axios.post as jest.Mock).mockResolvedValue({ data: [second] });
    view.rerender(<TrackedBehaviorPanel data={overview(second)} setPanelName={jest.fn()} />);
    await screen.findByRole("button", { name: new RegExp(second.studentEmail) });
    expect(screen.queryByRole("button", { name: new RegExp(first.studentEmail) })).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledTimes(1);
  });

  test("an empty refreshed roster cannot be repopulated by an earlier response", async () => {
    const a = deferred();
    (axios.post as jest.Mock).mockReturnValueOnce(a.promise);
    const view = render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    const empty: any = { teacher: { classes: [{ ...overview().teacher.classes[0], classRoster: [] }] } };
    view.rerender(<TrackedBehaviorPanel data={empty} setPanelName={jest.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: /Math.*Period: period1/ }));
    await act(async () => { a.resolve({ data: [first] }); });
    expect(screen.getByText("No students found for this class roster.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  test.each(["success", "failure"])("late behavior-type %s cannot replace the current visible catalog", async outcome => {
    const a = deferred(), b = deferred();
    (axios.get as jest.Mock).mockReturnValueOnce(a.promise).mockReturnValueOnce(b.promise);
    const data = overview();
    const view = render(<TrackedBehaviorPanel data={data} setPanelName={jest.fn()} />);
    await openRoster();
    sessionStorage.setItem("Authorization", "synthetic-second");
    view.rerender(<TrackedBehaviorPanel data={data} setPanelName={jest.fn()} />);
    await act(async () => { b.resolve({ data: types("Newer behavior") }); });
    fireEvent.click(await screen.findByRole("button", { name: new RegExp(first.studentEmail) }));
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByRole("button", { name: "Newer behavior" })).toBeInTheDocument();
    const error = jest.spyOn(console, "error");
    await act(async () => {
      if (outcome === "success") a.resolve({ data: types("Older behavior") });
      else a.reject(new Error("older catalog"));
    });
    expect(screen.getByRole("button", { name: "Newer behavior" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Older behavior" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Phone Out" })).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });

  test("a current catalog failure retains the existing fallback behavior options", async () => {
    (axios.get as jest.Mock).mockRejectedValue(new Error("current catalog offline"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    await openTypes();
    expect(screen.getByRole("button", { name: "Phone Out" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Talking During Instruction" })).toBeInTheDocument();
  });

  test("current roster failures keep the existing error and empty-roster behavior", async () => {
    (axios.post as jest.Mock).mockRejectedValue(new Error("current roster offline"));
    jest.spyOn(console, "error").mockImplementation(() => {});
    render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    await screen.findByText("Failed to load students");
    fireEvent.click(screen.getByRole("button", { name: /Math.*Period: period1/ }));
    expect(screen.getByText("No students found for this class roster.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  test("unmount invalidates both pending roster and catalog failures", async () => {
    const a = deferred(), at = deferred();
    (axios.post as jest.Mock).mockReturnValueOnce(a.promise);
    (axios.get as jest.Mock).mockReturnValueOnce(at.promise);
    const view = render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    view.unmount();
    render(<TrackedBehaviorPanel data={overview()} setPanelName={jest.fn()} />);
    await openTypes();
    const error = jest.spyOn(console, "error");
    await act(async () => { a.reject(new Error("unmounted roster")); at.reject(new Error("unmounted catalog")); });
    expect(screen.getByRole("button", { name: "Current behavior" })).toBeInTheDocument();
    expect(screen.queryByText("Failed to load students")).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });
});

describe("punishment list requests", () => {
  beforeEach(() => (axios.get as jest.Mock).mockResolvedValue({ data: [] }));

  test("an empty archive leaves closed referrals available in Closed and All", async () => {
    const closed = punishment("Completed");
    closed.punishment.status = "CLOSED";
    (axios.get as jest.Mock).mockImplementation((url: string) => url.includes("/archived")
      ? Promise.reject({ response: { status: 404 } }) : Promise.resolve({ data: [closed] }));
    render(<GlobalPunishmentPanel roleType="teacher" />);
    await screen.findByText("No open referrals found.");
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Referral status" }));
    fireEvent.click(screen.getByRole("option", { name: "Closed" }));
    expect(await screen.findByText("Completed Student")).toBeVisible();
    fireEvent.mouseDown(screen.getByRole("combobox", { name: "Referral status" }));
    fireEvent.click(screen.getByRole("option", { name: "All" }));
    expect(await screen.findByText("Completed Student")).toBeVisible();
  });

  test.each(["success", "failure"])("a late earlier-role %s cannot replace the newer visible list", async outcome => {
    const a = deferred(), b = deferred();
    queuePunishmentReads(a, b);
    const view = render(<GlobalPunishmentPanel roleType="teacher" />);
    view.rerender(<GlobalPunishmentPanel roleType="admin" />);
    await act(async () => { b.resolve({ data: [punishment("Newer")] }); });
    expect(screen.getByText("Newer Student")).toBeInTheDocument();
    const error = jest.spyOn(console, "error");
    await act(async () => {
      if (outcome === "success") a.resolve({ data: [punishment("Older")] });
      else a.reject(new Error("older list"));
    });
    expect(screen.getByText("Newer Student")).toBeInTheDocument();
    expect(screen.queryByText("Older Student")).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });

  test.each(["success", "failure"])("an older list %s/finally leaves the current loading indicator active", async outcome => {
    const a = deferred(), b = deferred();
    queuePunishmentReads(a, b);
    const view = render(<GlobalPunishmentPanel roleType="teacher" />);
    view.rerender(<GlobalPunishmentPanel roleType="admin" />);
    await act(async () => {
      if (outcome === "success") a.resolve({ data: [punishment("Older")] });
      else a.reject(new Error("older list"));
    });
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
    expect(screen.queryByText("Older Student")).not.toBeInTheDocument();
    await act(async () => { b.resolve({ data: [punishment("Newer")] }); });
    expect(screen.getByText("Newer Student")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  test("header changes refresh the list without allowing the previous header's response to win", async () => {
    const a = deferred(), b = deferred();
    queuePunishmentReads(a, b);
    const view = render(<GlobalPunishmentPanel roleType="teacher" />);
    sessionStorage.setItem("Authorization", "synthetic-second");
    view.rerender(<GlobalPunishmentPanel roleType="teacher" />);
    await act(async () => { b.resolve({ data: [punishment("Newer")] }); });
    await act(async () => { a.resolve({ data: [punishment("Older")] }); });
    expect(screen.getByText("Newer Student")).toBeInTheDocument();
    expect(screen.queryByText("Older Student")).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenLastCalledWith(expect.stringContaining("archived"), {
      headers: { Authorization: "Bearer synthetic-second" },
    });
  });

  test("sequential refreshes keep the existing teacher filtering", async () => {
    (axios.get as jest.Mock).mockImplementation((url: string) => Promise.resolve({ data: url.includes("punishmentsDTO") ?
      [punishment("Visible"), punishment("Other", "other@school.test")] : [] }));
    const view = render(<GlobalPunishmentPanel roleType="admin" />);
    await screen.findByText("Other Student");
    view.rerender(<GlobalPunishmentPanel roleType="teacher" />);
    await waitFor(() => expect(screen.queryByRole("progressbar")).not.toBeInTheDocument());
    expect(screen.getByText("Visible Student")).toBeInTheDocument();
    expect(screen.queryByText("Other Student")).not.toBeInTheDocument();
  });

  test("a current failure preserves the previous list and ends loading", async () => {
    (axios.get as jest.Mock).mockResolvedValueOnce({ data: [punishment("Saved")] }).mockResolvedValueOnce({ data: [] });
    const view = render(<GlobalPunishmentPanel roleType="admin" />);
    await screen.findByText("Saved Student");
    const failure = new Error("current list offline");
    const error = jest.spyOn(console, "error").mockImplementation(() => {});
    (axios.get as jest.Mock).mockRejectedValue(failure);
    sessionStorage.setItem("Authorization", "synthetic-second");
    view.rerender(<GlobalPunishmentPanel roleType="admin" />);
    await screen.findByText("Saved Student");
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(error).toHaveBeenCalledWith(failure);
  });

  test("StrictMode replay retains only the current load", async () => {
    const a = deferred(), b = deferred();
    queuePunishmentReads(a, b);
    render(<StrictMode><GlobalPunishmentPanel roleType="admin" /></StrictMode>);
    await act(async () => { b.resolve({ data: [punishment("Replayed")] }); });
    await act(async () => { a.resolve({ data: [punishment("Older")] }); });
    expect(screen.getByText("Replayed Student")).toBeInTheDocument();
    expect(screen.queryByText("Older Student")).not.toBeInTheDocument();
  });

  test("unmount prevents late list failures from affecting the remounted list", async () => {
    const a = deferred(), b = deferred();
    queuePunishmentReads(a, b);
    const view = render(<GlobalPunishmentPanel roleType="teacher" />);
    view.unmount();
    render(<GlobalPunishmentPanel roleType="admin" />);
    await act(async () => { b.resolve({ data: [punishment("Remounted")] }); });
    const error = jest.spyOn(console, "error");
    await act(async () => { a.reject(new Error("unmounted list")); });
    expect(screen.getByText("Remounted Student")).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(error).not.toHaveBeenCalled();
  });
});
