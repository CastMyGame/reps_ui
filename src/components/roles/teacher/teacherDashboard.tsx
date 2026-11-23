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

const TeacherDashboard = () => {
  const [loggedIn, setLoggedIn] = useState(true);
  const [data, setData] = useState<TeacherOverviewDto>({});
  const teacher = data.teacher;
  const classCount = teacher?.classes?.length ?? 0;
  const studentCount = new Set(teacher?.classes?.flatMap(c => c.classRoster ?? []) ?? []).size;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [students, setStudents] = useState<Student[]>([]);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [rosterError, setRosterError] = useState("");
  const rosterRequest = useRef(0);
  const overviewRequest = useRef(0);
  const [openNotificationDrawer, setOpenNotificationDrawer] = useState(false);
  const [panelName, setPanelName] = useState("overview");
  const [enrollmentMode, setEnrollmentMode] = useState<EnrollmentMode>("existing");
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
      setData(response);
      void loadStudents(response.teacher);
    } catch {
      if (request === overviewRequest.current) setError("We could not load your dashboard. Please try again.");
    } finally {
      if (request === overviewRequest.current) setLoading(false);
    }
  }, [loadStudents]);

  useEffect(() => {
    if (panelName === "overview") void loadOverview();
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
          />
        </div>

        <div className="header">
          {renderTeacherPanel()}
        </div>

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
      {rosterLoading && <p role="status">Refreshing student names…</p>}
      {rosterError && <div role="alert">{rosterError} <button type="button" onClick={() => teacher && void loadStudents(teacher)}>Retry student names</button></div>}
      {renderPanels()}
    </div>;
  }

  function renderPanels() {
    return (
      <>
        {["overview", "student", "classUpdate"].includes(panelName) && <section aria-label="Student enrollment">
          <button type="button" onClick={() => { setEnrollmentMode("existing"); setPanelName("studentEnrollment"); }}>Enroll existing student</button>
          <button type="button" onClick={() => { setEnrollmentMode("new"); setPanelName("studentEnrollment"); }}>Create and enroll new student</button>
        </section>}
        {panelName === "studentEnrollment" && <StudentEnrollmentForm initialMode={enrollmentMode} onEnrolled={handleUpdated} onViewClasses={() => setPanelName("student")} />}
        {panelName === "overview" && !teacher?.classes?.length && <section aria-labelledby="first-class-heading">
          <h2 id="first-class-heading">No classes yet</h2>
          <p>Create a class, then add students to build your roster.</p>
          <button type="button" onClick={() => setPanelName("classUpdate")}>Create your first class</button>
        </section>}
        {panelName === "overview" && <p aria-label="Classroom counts">{classCount} {classCount === 1 ? "class" : "classes"} · {studentCount} {studentCount === 1 ? "student" : "students"}</p>}
        {panelName === "overview" && data && (
          <TeacherOverviewPanel
            setPanelName={setPanelName}
            data={data}
            students={students}
          />
        )}
        {panelName === "student" && (
          <TeacherStudentPanel setPanelName={setPanelName} data={data} />
        )}
        {panelName === "punishment" && (
          <GlobalPunishmentPanel roleType={"teacher"} />
        )}
        {panelName === "createPunishment" && (
          <CreatePunishmentPanel setPanelName={setPanelName} data={data} />
        )}
        {panelName === "createOfficeReferral" && (
          <CreateOfficeReferralPanel data={data} />
        )}
        {panelName === "ftc" && <TeacherFTCPanel />}
        {panelName === "levelThree" && <LevelThreePanel roleType={"TEACHER"} />}
        {panelName === "spendPoints" && <SpendPage data={data} />}
        {panelName === "trackedBehavior" && <TrackedBehaviorPanel setPanelName={setPanelName} data={data} />}
        {panelName === "classUpdate" && (
          <ClassUpdate setPanelName={setPanelName} teacher={teacher} onUpdated={handleUpdated} />
        )}
        {panelName === "assignmentTemplates" && (
          <TeacherAssignmentTemplatesPanel />
        )}
      </>
    );
  }
};

export default TeacherDashboard;
