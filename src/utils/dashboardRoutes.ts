import { useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";

// Keep existing panel callbacks while making the router the source of navigation state.
export const dashboardPaths: Record<string, string> = {
  overview: "",
  student: "classes",
  classUpdate: "classes/edit",
  studentEnrollment: "classes/enroll",
  punishment: "referrals",
  createPunishment: "referrals/new",
  createOfficeReferral: "office-referrals/new",
  ftc: "failure-to-complete",
  levelThree: "level-three",
  spendPoints: "points",
  trackedBehavior: "tracked-behaviors",
  assignmentTemplates: "assignment-templates",
  viewTeacher: "teachers",
  userManagement: "accounts/create",
  createNewStudent: "students/new",
  studentManagement: "students/manage",
  archived: "referrals/archived",
  createEditAssignments: "assignments",
};

export function useDashboardPanel(base: string) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const path = pathname.slice(base.length).replace(/^\//, "").replace(/\/$/, "");
  const panelName = path.startsWith("classes/edit/")
    ? "classUpdate"
    : Object.keys(dashboardPaths).find(key => dashboardPaths[key] === path) ?? "overview";
  const setPanelName = useCallback((panel: string) => {
    const destination = dashboardPaths[panel];
    if (destination !== undefined) navigate(destination ? `${base}/${destination}` : base);
  }, [base, navigate]);
  return { panelName, setPanelName };
}
