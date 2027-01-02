import ReflectionTasks from "../../globalComponents/referrals/ReflectionTasks";
import React, { useEffect, useRef, useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { dashboardPaths, useDashboardPanel } from "src/utils/dashboardRoutes";
import SchoolAccountManagement from "src/components/globalComponents/users/SchoolAccountManagement";
import AdminClassRosterPage from "src/components/globalComponents/components/generic-components/AdminClassRosterPage";
import Drawer from "@mui/material/Drawer";
import CreatePunishmentPanel from "src/components/globalComponents/referrals/createPunishmentPanel";
import CreateNewStudentPanel from "src/components/globalComponents/users/createNewStudentPanel";
import ISSWidget from "src/components/globalComponents/issWidget";
import DetentionWidget from "src/components/globalComponents/detentionWidget";
import AdminTeacherPanel from "src/components/roles/admin/adminTeacherPanel";
import GlobalPunishmentPanel from "src/components/globalComponents/referrals/globalPunishmentPanel";
import GlobalArchivedPunishmentPanel from "src/components/globalComponents/referrals/globalArchivedPunishmentPanel";
import AdminOverviewPanel from "src/components/roles/admin/adminOverview";
import AssignmentManager from "src/utils/AssignmentManager";
import TeacherStudentPanel from "src/components/roles/teacher/teacherStudentPanel";
import AddTeacherForm from "src/components/globalComponents/users/addTeacherForm";
import { get, handleLogout } from "../../../utils/api/api";
import LoadingWheelPanel from "src/components/roles/student/LoadingWheelPanel";
import { ContactUsModal } from "src/security/contactUsModal";
import { NavigationAdmin } from "src/components/globalComponents/updatedLanding/navigation-admin";
import SpendPage from "src/components/globalComponents/spendPage/spend-page";
import CreateOfficeReferralPanel from "src/components/globalComponents/referrals/createOfficeReferral";
import Snackbar from "@mui/material/Snackbar";
import MuiAlert from "@mui/material/Alert";
import EditStudentPanel from "src/components/globalComponents/users/editStudentPanel";
import { AdminOverviewDto } from "src/types/responses";

const Alert = React.forwardRef<
  HTMLDivElement,
  React.ComponentProps<typeof MuiAlert>
>(function Alert(props, ref) {
  return <MuiAlert elevation={6} ref={ref} variant="filled" {...props} />;
});

const AdminDashboard = () => {
  const [loggedIn, setLoggedIn] = useState(true);
  const [openNotificationDrawer, setOpenNotificationDrawer] = useState(false);
  const { panelName, setPanelName } = useDashboardPanel("/dashboard/admin");
  const navigate = useNavigate();
  const hasOverview = useRef(false);
  const [modalType, setModalType] = useState("");
  const [adminDto, setAdminDto] = useState<AdminOverviewDto | null>(null);
  const [toast, setToast] = useState({ visible: false, message: "" });

  const [isDropdownOpen, setIsDropdownOpen] = useState("");

  const handleClose = (
    event: React.SyntheticEvent | Event,
    reason?: string
  ) => {
    if (reason === "clickaway") {
      return;
    }

    setToast({ visible: false, message: "" });
  };

  useEffect(() => {
    if (sessionStorage.getItem("Authorization") === null) {
      window.location.href = "/login";
    } else {
      setLoggedIn(true);
    }
  }, []);

  const toggleNotificationDrawer = (open: boolean) => {
    setOpenNotificationDrawer(open);
  };

  // Refresh the source list after a confirmed office decision.
  useEffect(() => {
    const fetchPunishmentData = async () => {
      try {
        const result = await get("DTO/v1/AdminOverviewData");
        hasOverview.current = true;
        setAdminDto(result);
      } catch (err) {
        console.error("Error Fetching Data: ", err);
      }
    };

    if (panelName === "overview" || !hasOverview.current) {
      fetchPunishmentData();
    }
    window.addEventListener("reps:office-closed", fetchPunishmentData);
    return () => window.removeEventListener("reps:office-closed", fetchPunishmentData);
  }, [panelName]);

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

          <Snackbar
            anchorOrigin={{ vertical: "top", horizontal: "center" }}
            open={toast.visible}
            autoHideDuration={6000}
            onClose={handleClose}
          >
            <Alert
              onClose={handleClose}
              severity="success"
              sx={{ width: "100%" }}
            >
              {toast.message}
            </Alert>
          </Snackbar>

          <NavigationAdmin panel={panelName}
            toggleNotificationDrawer={toggleNotificationDrawer}
            setModalType={setModalType}
            setPanelName={setPanelName}
            setDropdown={setIsDropdownOpen}
            whichDropdownOpen={isDropdownOpen}
            setLogin={handleLogout}
          />
        </div>

        <main className="header" aria-label="Administrator workspace">
          <div className="">
            <div className="left-main">
              <div className="main-content-panel">
                <Routes>
                <Route index element={!adminDto ? (
                  <LoadingWheelPanel />
                ) : (
                    <><ReflectionTasks /><AdminOverviewPanel adminDto={adminDto} /></>
                )} />
                <Route path={dashboardPaths.viewTeacher} element={adminDto ? <AdminTeacherPanel adminDto={adminDto} /> : <LoadingWheelPanel />} />
                <Route path={dashboardPaths.student} element={adminDto ? (
                  <TeacherStudentPanel
                    setPanelName={setPanelName}
                    data={adminDto}
                  />
                ) : <LoadingWheelPanel />} />
                <Route path={dashboardPaths.classUpdate} element={<SchoolAccountManagement onManageClasses={teacher => navigate(`/dashboard/admin/classes/edit/${encodeURIComponent(teacher.email)}`)} />} />
                <Route path={`${dashboardPaths.classUpdate}/:teacherEmail`} element={<AdminClassRosterPage />} />
                <Route path={dashboardPaths.punishment} element={
                  <GlobalPunishmentPanel roleType={"admin"} />
                } />
                <Route path={dashboardPaths.createPunishment} element={adminDto ? (
                  <CreatePunishmentPanel
                    setPanelName={setPanelName}
                    data={adminDto}
                  />
                ) : <LoadingWheelPanel />} />
                <Route path={dashboardPaths.createOfficeReferral} element={adminDto ? (
                  <CreateOfficeReferralPanel data={adminDto} />
                ) : <LoadingWheelPanel />} />
                <Route path="students/new" element={<CreateNewStudentPanel />} />
                <Route path={dashboardPaths.userManagement} element={adminDto ? (
                  <AddTeacherForm adminDto={adminDto} />
                ) : <LoadingWheelPanel />} />
                <Route path={dashboardPaths.studentManagement} element={<EditStudentPanel />} />
                <Route path={dashboardPaths.archived} element={
                  <GlobalArchivedPunishmentPanel
                    filter={"PENDING"}
                    roleType={"admin"}
                  />
                } />
                <Route path={dashboardPaths.createEditAssignments} element={<AssignmentManager />} />
                <Route path={dashboardPaths.spendPoints} element={adminDto ? (
                  <SpendPage data={adminDto} />
                ) : <LoadingWheelPanel />} />
                <Route path="*" element={<Navigate to="/dashboard/admin" replace />} />
                </Routes>
              </div>
            </div>
          </div>
        </main>

        <Drawer
          anchor="right"
          open={openNotificationDrawer}
          onClose={() => toggleNotificationDrawer(false)}
        >
          {/* <NotificationBar notificationData={data}/> */}
          <DetentionWidget />

          <ISSWidget />
        </Drawer>
      </div>
    )
  );
};

export default AdminDashboard;
