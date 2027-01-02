import { useState, useRef } from "react";
import EmailCapabilityIndicator from "../EmailCapabilityIndicator";
import "./landing.css";
import "./DashboardNav.css";

export interface Actions {
  setPanelName: (name: string) => void;
  setLogin: () => void;
  setDropdown: (value: string) => void;
  panel?: string;
}
export interface StaffActions extends Actions {
  toggleNotificationDrawer: (open: boolean) => void;
  setModalType: (type: string) => void;
  whichDropdownOpen: string;
}

export function DashboardNav({ actions, staff, admin, reviews = 0 }: {
  actions: Actions;
  staff?: StaffActions;
  admin?: boolean;
  reviews?: number;
}) {
  const [open, setOpen] = useState("");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const close = () => setOpen("");
  const panel = (name: string, label: React.ReactNode) =>
    <button type="button" aria-current={actions.panel === name ? "page" : undefined}
      onClick={() => { actions.setDropdown(""); actions.setPanelName(name); }}>{label}</button>;
  const group = (label: string, panels: string[], children: React.ReactNode) =>
    <li aria-current={panels.includes(actions.panel || "") ? "location" : undefined}>
      <button type="button" aria-expanded={open === label} onClick={event => {
        trigger.current = event.currentTarget;
        setOpen(open === label ? "" : label);
      }}>{label}</button>
      {open === label && <div className="dashboard-links" onClick={close}>{children}</div>}
    </li>;

  return <nav className={"dashboard-nav" + (staff && !admin ? " teacher-navigation" : "")}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) close(); }}
    onKeyDown={e => { if (open && e.key === "Escape") { close(); trigger.current?.focus(); } }}>
    <strong>Welcome {sessionStorage.getItem("userName")}!</strong>
    <ul>
      {staff ? <>
        <li>{panel("overview", "Overview")}</li>
        {group("Referrals", ["createPunishment", "punishment", "createOfficeReferral", "trackedBehavior"], <>
          {panel("createPunishment", "New Teacher Referral/Shout Out")}
          {panel("punishment", "Existing Referrals/Shout Outs")}
          {panel("createOfficeReferral", admin ? "New Office Referral" : "New Office Managed Referral")}
          {!admin && panel("trackedBehavior", "New Tracked Behavior")}
        </>)}
        {admin ? group("Reports", ["student", "viewTeacher"], <>
          {panel("student", "By Students")}
          {panel("viewTeacher", "By Teachers")}
        </>) : <>
          {group("Classes", ["student", "classUpdate", "studentEnrollment"], <>
            {panel("student", "Class Rosters")}
            {panel("classUpdate", "Edit Class Rosters")}
            <button type="button" onClick={() => staff.setModalType("classAnnouncement")}>Class Announcement</button>
            <button type="button" onClick={() => staff.setModalType("spotter")}>Spot Students</button>
          </>)}
          <li>{panel("levelThree", <>My Tasks{reviews > 0 && <span aria-label={reviews + " reflections awaiting review"}> {reviews}</span>}</>)}</li>
        </>}
        {group("More", admin ? ["createEditAssignments", "userManagement", "classUpdate", "studentManagement", "archived"] : ["assignmentTemplates"], <>
          <button type="button" onClick={() => staff.toggleNotificationDrawer(true)}>Detention/ISS List</button>
          {admin ? <>
            {panel("createEditAssignments", "Create/Edit Assignments")}
            {panel("userManagement", "Create a Student")}
            {panel("classUpdate", "Edit Class Rosters")}
            {panel("studentManagement", "Edit a Student")}
            {panel("archived", "Archived")}
          </> : panel("assignmentTemplates", "Assignment Templates")}
          {["ADMIN", "TEACHER"].includes(sessionStorage.getItem("role") || "") && <a href="/account/student-access">Student Access</a>}
          <a href="/account/gmail">Gmail Settings</a>
          <a href="/account/notifications">Email Status</a>
          <EmailCapabilityIndicator compact />
          <button type="button" onClick={() => staff.setModalType("contact")}>Contact Us</button>
        </>)}
      </> : <>
        <li>{panel("openAssignments", "Open Assignments")}</li>
        <li>{panel("closedAssignments", "Contact History")}</li>
      </>}
      <li><button type="button" onClick={actions.setLogin}>Logout</button></li>
    </ul>
  </nav>;
}
