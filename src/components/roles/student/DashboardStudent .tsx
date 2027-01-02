import ReflectionTasks from "../../globalComponents/referrals/ReflectionTasks";
import { useCallback, useEffect, useRef, useState } from "react";
import Drawer from "@mui/material/Drawer";
import NotificationBar from "src/components/notification-bar/NotificationBar";
import StudentClosedPunishmentPanel from "src/components/roles/student/studentClosePunishmentPanel";
import StudentOpenPunishmentPanel from "src/components/roles/student/studentOpenPunishmentPanel";
import ShoutOutWidget from "src/components/globalComponents/shoutOutWidget";
import TotalPositivePoints from "src/components/globalComponents/users/positivePointsComponents";
import "./studentOverview.css";
import ViolationPage from "src/forms/ViolationPage";
import { get, handleLogout } from "../../../utils/api/api";
import LoadingWheelPanel from "src/components/roles/student/LoadingWheelPanel";
import { ContactUsModal } from "src/security/contactUsModal";
import NavigationStudent from "src/components/globalComponents/updatedLanding/navigation-student";
import StudentReferralsByWeek from "../../globalComponents/dataDisplay/studentReferralsByBehavior";
import StudentReferralsPieChart from "src/components/globalComponents/dataDisplay/studentReferralsPieChart";
import { OfficeReferral, TeacherReferral } from "src/types/responses";
import { School, Student } from "src/types/school";
import { ZoomableCard } from "src/helperComponents/displayHelpers";

import { studentRows } from "./studentRows";

const StudentDashboard = () => {
  const [assignmentDirty, setAssignmentDirty] = useState(false);
  const saveAssignment = useRef<(() => Promise<boolean>)>();
  const registerSave = useCallback((save?: () => Promise<boolean>) => { saveAssignment.current = save; }, []);
  const leaveAssignment = async (next: () => void) => {
    if (assignmentDirty && (!saveAssignment.current || !await saveAssignment.current())) return;
    next();
  };
  const [loggedIn, setLoggedIn] = useState(true);
  const [punishments, setPunishments] = useState<TeacherReferral[]>([]);
  const [referrals, setReferrals] = useState<OfficeReferral[]>([]);
  const [modalType, setModalType] = useState("");
  const [, setIsDropdownOpen] = useState("");
  const [openNotificationDrawer, setOpenNotificationDrawer] = useState(false);
  const [panelName, setPanelName] = useState("openAssignments");
  const [selectAssignmentToStart, setSelectAssignmentToStart] = useState<
    TeacherReferral | OfficeReferral
  >();
  const [studentDetails, setStudentDetails] = useState<Student | undefined>();
  const [school, setSchool] = useState<School | undefined>();

  useEffect(() => {
    if (sessionStorage.getItem("Authorization") === null) {
      window.location.href = "/login";
    } else {
      setLoggedIn(true);
    }
  }, []);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const response = await get(`DTO/v1/StudentOverviewData`);
        const email = sessionStorage.getItem("email");
        setPunishments(studentRows<TeacherReferral>(response.punishments, email));
        setStudentDetails(response.student);
        setSchool(response.school);
        setReferrals(studentRows<OfficeReferral>(response.officeReferrals, email));
      } catch (err) {
        console.error(err);
      }
    };

    fetchData();
  }, [panelName]);

  const toggleNotificationDrawer = (open: boolean) => {
    setOpenNotificationDrawer(open);
  };

  const handleStartAssignment = (data: TeacherReferral | OfficeReferral) => {
    setSelectAssignmentToStart(data);
    setPanelName("startAssignment");
  };

  const guided = panelName === "startAssignment" && selectAssignmentToStart &&
    "assignmentWork" in selectAssignmentToStart && !!selectAssignmentToStart.assignmentWork?.template?.guidedFormatVersion;

  return loggedIn ? (
    <div className={guided ? "guided-student-page" : undefined}>
      <div>
        {modalType === "contact" && (
          <ContactUsModal setContactUsDisplayModal={setModalType} />
        )}

        <NavigationStudent panel={panelName}
          setPanelName={(panel: any) => { void leaveAssignment(() => setPanelName(panel)); }}
          setDropdown={setIsDropdownOpen}
          setLogin={() => { void leaveAssignment(handleLogout); }}
        />
      </div>
      <div className="student-main-content">
        {!guided && <div style={{ width: "100%" }} className="dashboard-title">
          <div>Student Dashboard</div>
        </div>}

        {punishments == null ? (
          <div
            style={{
              backgroundColor: "white",
              height: "80vh",
              marginTop: "10px",
            }}
            className="student-panel"
          >
            <LoadingWheelPanel />
          </div>
        ) : (
          <>
            <div className={guided ? "guided-assignment-panel" : "student-panel"}>
              {panelName === "closedAssignments" && (
                <StudentClosedPunishmentPanel listOfPunishments={punishments} />
              )}
              {panelName === "openAssignments" && (
                <main className="student-summary">
                  <section aria-label="Open assignments">
                    <StudentOpenPunishmentPanel listOfReferrals={referrals}
                      listOfPunishments={punishments} handleStartAssignment={handleStartAssignment} />
                    <ReflectionTasks student />
                  </section>
                  <div className="student-highlights">
                    <section className="student-balance">
                      <ZoomableCard title="Total Positive Points">
                        <TotalPositivePoints data={studentDetails} school={school} />
                      </ZoomableCard>
                    </section>
                    <section aria-label="Positive recognition">
                      <ShoutOutWidget listOfPunishments={punishments} />
                    </section>
                  </div>
                  <div className="student-reports">
                    <section>
                      <h3>Referrals Over Time</h3>
                      {punishments.length ? <ZoomableCard title="Referrals Over Time">
                        <StudentReferralsByWeek data={punishments} />
                      </ZoomableCard> : <p>No referral history yet.</p>}
                    </section>
                    <section>
                      <h3>Referral Breakdown</h3>
                      <ZoomableCard title="Referral Breakdown">
                        <StudentReferralsPieChart data={punishments} />
                      </ZoomableCard>
                    </section>
                  </div>
                </main>
              )}
              {panelName === "startAssignment" && selectAssignmentToStart && (
                <ViolationPage assignment={selectAssignmentToStart} onDirtyChange={setAssignmentDirty} onSaveReady={registerSave}
                  onReturnHome={() => { setSelectAssignmentToStart(undefined); setPanelName("openAssignments"); }} />
              )}
            </div>
          </>
        )}

        <Drawer
          anchor="right"
          open={openNotificationDrawer}
          onClose={() => toggleNotificationDrawer(false)}
        >
          <NotificationBar />
        </Drawer>
      </div>
    </div>
  ) : null;
};

export default StudentDashboard;
