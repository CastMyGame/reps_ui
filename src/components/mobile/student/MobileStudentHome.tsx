import ReflectionTasks from "../../globalComponents/referrals/ReflectionTasks";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AssignmentRoundedIcon from "@mui/icons-material/AssignmentRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import CircularProgress from "@mui/material/CircularProgress";
import { get, handleLogout } from "../../../utils/api/api";
import EmailCapabilityIndicator from "../../globalComponents/EmailCapabilityIndicator";
import { OfficeReferral, TeacherReferral } from "../../../types/responses";
import ViolationPage from "../../../forms/ViolationPage";
import "./student-mobile.css";

type StudentOverview = {
  student?: { firstName?: string; lastName?: string };
  punishments?: TeacherReferral[];
  officeReferrals?: OfficeReferral[];
};

const MobileStudentHome = () => {
  const [reflections, setReflections] = useState(0);
  const navigate = useNavigate();
  const [overview, setOverview] = useState<StudentOverview>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<TeacherReferral>();

  useEffect(() => {
    if (selected) return;
    get("DTO/v1/StudentOverviewData")
      .then(setOverview)
      .catch(() => setError("We could not load your assignments. Please try again."))
      .finally(() => setLoading(false));
  }, [selected]);

  const assignments = useMemo(() => (overview.punishments ?? [])
    .filter((item) => item.status === "OPEN" || item.status === "PENDING"), [overview]);
  const firstName = overview.student?.firstName || sessionStorage.getItem("userName") || "Student";

  if (selected) return <main className="mobile-student-app guided-student-page">
    <nav className="guided-mobile-nav" aria-label="Assignment navigation">
      <button type="button" onClick={() => setSelected(undefined)}>Back to assignments</button>
    </nav>
    <div className="guided-assignment-panel">
      <ViolationPage assignment={selected} onReturnHome={() => setSelected(undefined)} />
    </div>
  </main>;

  return <main className="mobile-student-app">
    <header className="mobile-student-header">
      <div className="mobile-student-mark" aria-hidden="true"><AssignmentRoundedIcon /></div>
      <div><span>REPS</span><h1>Student home</h1></div>
      <button type="button" onClick={handleLogout} aria-label="Sign out"><LogoutRoundedIcon /></button>
    </header>
    <section className="mobile-student-content" aria-busy={loading}>
      <p className="mobile-student-eyebrow">Your school day</p>
      <h2>Hi, {firstName}</h2>
      <ReflectionTasks student onCount={setReflections} />
      <p className="mobile-student-intro">Keep track of the work that needs your attention.</p>
      <EmailCapabilityIndicator />
      {loading ? <div className="mobile-student-loading"><CircularProgress size={26} /> Loading assignments</div> : error ? <p className="mobile-student-error" role="alert">{error}</p> : <>
        <section className="mobile-student-stats"><div><AssignmentRoundedIcon /><strong>{assignments.length + reflections}</strong><span>to complete</span></div><div><CheckCircleRoundedIcon /><strong>—</strong><span>completed</span></div></section>
        <section className="mobile-student-section" aria-labelledby="student-assignments"><h3 id="student-assignments">Assignments to complete</h3>{overview.officeReferrals?.some(r => r.status !== "CLOSED") && <p>Office referrals are handled by the principal. Check Level 4 reflections separately.</p>}
          {assignments.length === 0 ? <div className="mobile-student-empty"><CheckCircleRoundedIcon /><strong>{reflections ? 'See your reflections above' : 'You’re all caught up'}</strong></div> : <div className="mobile-student-list">{assignments.map((item) => <article key={item.punishmentId}><div><strong>{item.infractionName}</strong><p>{item.infractionDescription?.[0] || "Review this assignment with your teacher."}</p><small>{item.status === "PENDING" ? "Waiting for teacher approval" : "Ready to start"}</small></div><button type="button" disabled={item.status === "PENDING"} onClick={() => {
            if (item.assignmentWork?.template?.guidedFormatVersion) setSelected(item);
            else navigate("/dashboard/student");
          }}>{item.status === "PENDING" ? "Pending" : "Open"}</button></article>)}</div>}
        </section>
      </>}
    </section>
  </main>;
};

export default MobileStudentHome;
