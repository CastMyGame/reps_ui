import ReflectionTasks from "../../globalComponents/referrals/ReflectionTasks";
import React, { useCallback, useEffect, useRef, useState } from "react";
import Drawer from "@mui/material/Drawer";
import CreatePunishmentPanel from "src/components/globalComponents/referrals/createPunishmentPanel";
import TeacherStudentPanel from "src/components/roles/teacher/teacherStudentPanel";
import TeacherFTCPanel from "src/components/roles/teacher/FTCpanel";
import GlobalPunishmentPanel from "src/components/globalComponents/referrals/globalPunishmentPanel";
import TeacherOverviewPanel from "src/components/roles/teacher/teacherOverview";
import DetentionWidget from "src/components/globalComponents/detentionWidget";
import ISSWidget from "src/components/globalComponents/issWidget";
import LevelThreePanel from "src/components/globalComponents/referrals/levelThreePanel";
import ClassAnnouncement from "src/components/globalComponents/components/generic-components/classAnnouncement";
import { ContactUsModal } from "../../../security/contactUsModal";
import { get, handleLogout } from "../../../utils/api/api";
import LoadingWheelPanel from "src/components/roles/student/LoadingWheelPanel";
import "../admin/admin.css";
import { NavigationLoggedIn } from "src/components/globalComponents/updatedLanding/navigation-loggedIn";
import SpendPage from "src/components/globalComponents/spendPage/spend-page";
import CreateOfficeReferralPanel from "src/components/globalComponents/referrals/createOfficeReferral";
import { ManageSpottersPopup } from "src/components/globalComponents/components/generic-components/manageSpottersPopup";
import ClassUpdate from "src/components/globalComponents/components/generic-components/classUpdate";
import { baseUrl } from "src/utils/jsonData";
import axios from "axios";
import { Employee, Student } from "src/types/school.js";
import { TeacherOverviewDto } from "src/types/responses.js";
import { TeacherAssignmentTemplatesPanel } from "src/components/globalComponents/components/generic-components/teacherAssignmentTemplateModel";
import TrackedBehaviorPanel from "src/components/globalComponents/trackedBehaviorPanel";
import StudentEnrollmentForm, { EnrollmentMode } from "src/components/globalComponents/components/generic-components/StudentEnrollmentForm";
import { Navigate, Route, Routes } from "react-router-dom";
import { dashboardPaths, useDashboardPanel } from "src/utils/dashboardRoutes";
import "./teacherDashboard.css";

const TeacherDashboard = () => {
  const [loggedIn, setLoggedIn] = useState(true);
  const [data, setData] = useState<TeacherOverviewDto>({});
  const teacher = data.teacher;
  const savedClasses = teacher?.classes;
  const classes = Array.isArray(savedClasses) ? savedClasses : undefined;
  const classCount = classes?.length ?? 0;
  const studentCount = new Set(classes?.flatMap(c => c.classRoster ?? []) ?? []).size;
  const canEnroll = classes?.some(c => c.className?.trim() && c.classPeriod?.trim()) ?? false;
  const needsFirstClass = classes?.length === 0;
  const needsStudents = canEnroll && classes?.every(c => Array.isArray(c.classRoster) && c.classRoster.length === 0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const rosterRequest = useRef(0);
  const overviewRequest = useRef(0);
  const hasOverview = useRef(false);
  const [openNotificationDrawer, setOpenNotificationDrawer] = useState(false);
  const [reviews, setReviews] = useState(0);
  const { panelName, setPanelName } = useDashboardPanel("/dashboard/teacher");
  const [enrollmentMode, setEnrollmentMode] = useState<EnrollmentMode>("existing");
  const [selectedClass, setSelectedClass] = useState<string>();
  const [modalType, setModalType] = useState("");
  const [isDropdownOpen, setIsDropdownOpen] = useState("");

  useEffect(() => {
    if (sessionStorage.getItem("Authorization") === null) {
      window.location.href = "/login";
    } else {
      setLoggedIn(true);
    }
  }, []);

  const loadStudents = useCallback(async (employee: Employee) => {
    const request = ++rosterRequest.current;
    const emails = Array.from(new Set(employee.classes?.flatMap(c => c.classRoster ?? []) ?? []));
    setStudents([]);
    setRosterError("");
    setRosterLoading(emails.length > 0);
    if (!emails.length) return;
    try {
      const response = await axios.post(`${baseUrl}/student/v1/getByEmailList`, emails, {
        headers: { Authorization: `Bearer ${sessionStorage.getItem("Authorization")}` },
      });
      if (!Array.isArray(response.data)) throw new Error("Invalid roster response");
      if (request === rosterRequest.current) setStudents(response.data);
    } catch {
      if (request === rosterRequest.current) setRosterError("We could not load your student names. Your saved classes are unchanged.");
    } finally {
      if (request === rosterRequest.current) setRosterLoading(false);
    }
  }, []);

  const loadOverview = useCallback(async () => {
    const request = ++overviewRequest.current;
    setLoading(true);
    setError("");
    try {
      const response: TeacherOverviewDto = await get("DTO/v1/TeacherOverviewData");
      if (!response?.teacher) throw new Error("Missing teacher overview");
      if (request !== overviewRequest.current) return;
      hasOverview.current = true;
      setData(response);
      void loadStudents(response.teacher);
    } catch {
      if (request === overviewRequest.current) setError("We could not load your dashboard. Please try again.");
    } finally {
      if (request === overviewRequest.current) setLoading(false);
    }
  }, [loadStudents]);

  useEffect(() => {
    if (panelName === "overview" || !hasOverview.current) void loadOverview();
    setModalType("");
  }, [panelName, loadOverview]);

  useEffect(() => () => {
    overviewRequest.current++;
    rosterRequest.current++;
  }, []);

  const handleUpdated = (updated: Employee) => {
    setData(current => ({ ...current, teacher: updated }));
    void loadStudents(updated);
  };

  const returnToClasses = (classSelection?: string) => {
    if (classSelection) setSelectedClass(classSelection);
    setPanelName("student");
  };

  const toggleNotificationDrawer = (open: boolean) => {
    setOpenNotificationDrawer(open);
  };

  if (!loggedIn) {
    return <LoadingWheelPanel />;
  }

  return (
    loggedIn && (
      <div>
        <div>
          {modalType === "contact" && (
            <ContactUsModal setContactUsDisplayModal={setModalType} />
          )}
          {modalType === "classAnnouncement" && (
            <ClassAnnouncement
              setContactUsDisplayModal={setModalType}
              teacher={teacher}
            />
          )}
          {modalType === "spotter" && (
            <ManageSpottersPopup
              setContactUsDisplayModal={setModalType}
              contactUsDisplayModal={modalType}
            />
          )}

          <NavigationLoggedIn
            toggleNotificationDrawer={toggleNotificationDrawer}
            setModalType={setModalType}
            setPanelName={setPanelName}
            setDropdown={setIsDropdownOpen}
            whichDropdownOpen={isDropdownOpen}
            setLogin={handleLogout}
            teacherPanel={panelName}
            reviews={reviews}
          />
        </div>

        <main className="header" aria-label="Teacher workspace">
          <div hidden={panelName !== "levelThree"}><ReflectionTasks onCount={setReviews} /></div>
          {renderTeacherPanel()}
        </main>

        <Drawer
          anchor="right"
          open={openNotificationDrawer}
          onClose={() => toggleNotificationDrawer(false)}
        >
          <DetentionWidget />

          <ISSWidget />
        </Drawer>
      </div>
    )
  );

  // Extracted function for readability
  function renderTeacherPanel() {
    if (loading) return <div role="status">Loading your dashboard…<LoadingWheelPanel /></div>;
    if (error) return <div role="alert">{error} <button type="button" onClick={() => void loadOverview()}>Retry dashboard</button></div>;

    return <div className="teacher-panel">
      {["overview", "student"].includes(panelName) && rosterLoading && <p role="status">Refreshing student names…</p>}
      {["overview", "student"].includes(panelName) && rosterError && <div role="alert">{rosterError} <button type="button" onClick={() => teacher && void loadStudents(teacher)}>Retry student names</button></div>}
      {renderPanels()}
    </div>;
  }

  function renderPanels() {
    return (
      <Routes>
        <Route index element={<>
          {(needsFirstClass || needsStudents) && (
            <aside className="teacher-setup-notice" aria-labelledby="teacher-setup-heading">
              <div>
                <h2 id="teacher-setup-heading">{needsFirstClass ? "Let's get your classroom set up" : "Your classes are ready for students"}</h2>
                <p>{needsFirstClass ? "Create your first class to begin adding students." : "Enroll an existing student or create and enroll a new one."}</p>
              </div>
              <button className="teacher-setup-action" type="button" onClick={() => setPanelName(needsFirstClass ? "classUpdate" : "student")}>
                {needsFirstClass ? "CREATE CLASS" : "ADD STUDENTS"}
              </button>
            </aside>
          )}
          <TeacherOverviewPanel
            setPanelName={setPanelName}
            data={data}
            students={students}
          />
          {classes && <p className="teacher-classroom-counts" aria-label="Classroom counts">{classCount} {classCount === 1 ? "class" : "classes"} · {studentCount} {studentCount === 1 ? "student" : "students"}</p>}
        </>} />
        <Route path={dashboardPaths.studentEnrollment} element={<StudentEnrollmentForm
          initialMode={enrollmentMode}
          initialClassKey={selectedClass}
          onEnrolled={handleUpdated}
          onViewClasses={returnToClasses}
        />} />
        <Route path={dashboardPaths.student} element={<>
          <div className="teacher-class-actions" role="group" aria-label="Class management">
            <button type="button" onClick={() => setPanelName("classUpdate")}>Edit Class Rosters</button>
            {canEnroll && <>
              <button type="button" onClick={() => { setEnrollmentMode("existing"); setPanelName("studentEnrollment"); }}>Enroll existing student</button>
              <button type="button" onClick={() => { setEnrollmentMode("new"); setPanelName("studentEnrollment"); }}>Create and enroll new student</button>
            </>}
          </div>
          <TeacherStudentPanel setPanelName={setPanelName} data={data} initialClassKey={selectedClass} onClassSelected={setSelectedClass} />
        </>} />
        <Route path={dashboardPaths.punishment} element={
          <GlobalPunishmentPanel roleType={"teacher"} />
        } />
        <Route path={dashboardPaths.createPunishment} element={
          <CreatePunishmentPanel setPanelName={setPanelName} data={data} />
        } />
        <Route path={dashboardPaths.createOfficeReferral} element={
          <CreateOfficeReferralPanel data={data} />
        } />
        <Route path={dashboardPaths.ftc} element={<TeacherFTCPanel />} />
        <Route path={dashboardPaths.levelThree} element={<LevelThreePanel roleType={"TEACHER"} />} />
        <Route path={dashboardPaths.spendPoints} element={<SpendPage data={data} />} />
        <Route path={dashboardPaths.trackedBehavior} element={<TrackedBehaviorPanel setPanelName={setPanelName} data={data} />} />
        <Route path={dashboardPaths.classUpdate} element={
          <ClassUpdate setPanelName={setPanelName} teacher={teacher} initialClassKey={selectedClass}
            onUpdated={handleUpdated} onViewClasses={returnToClasses} />
        } />
        <Route path={dashboardPaths.assignmentTemplates} element={
          <TeacherAssignmentTemplatesPanel />
        } />
        <Route path="*" element={<Navigate to="/dashboard/teacher" replace />} />
      </Routes>
    );
  }
};

export default TeacherDashboard;
