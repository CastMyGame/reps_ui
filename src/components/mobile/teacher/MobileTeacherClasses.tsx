import ClassUpdate from "../../globalComponents/components/generic-components/classUpdate";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import CircularProgress from "@mui/material/CircularProgress";
import { get } from "../../../utils/api/api";
import { baseUrl } from "../../../utils/jsonData";
import { Employee, Student } from "../../../types/school";
import { TeacherOverviewDto } from "../../../types/responses";
import MobileTeacherShell from "./MobileTeacherShell";
import "../mobile.css";
import { useLocation, useNavigate } from "react-router-dom";
import { formatClassPeriod } from "../../../utils/roster";

const MobileTeacherClasses = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [overview, setOverview] = useState<TeacherOverviewDto>({});
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rosterError, setRosterError] = useState("");
  const [rosterLoading, setRosterLoading] = useState(false);
  const [showEditor, setShowEditor] = useState(Boolean(location.state?.createFirstClass));
  const overviewRequest = useRef(0);
  const rosterRequest = useRef(0);

  const loadStudents = useCallback(async (teacher: Employee) => {
    const request = ++rosterRequest.current;
    const emails = Array.from(new Set(teacher.classes?.flatMap(item => item.classRoster ?? []) ?? []));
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

  const loadClasses = useCallback(async () => {
    const request = ++overviewRequest.current;
    setLoading(true);
    setError("");
    try {
      const teacherOverview: TeacherOverviewDto = await get("DTO/v1/TeacherOverviewData");
      if (!teacherOverview?.teacher) throw new Error("Missing teacher overview");
      if (request !== overviewRequest.current) return;
      setOverview(teacherOverview);
      void loadStudents(teacherOverview.teacher);
    } catch {
      if (request === overviewRequest.current) setError("We could not load your classes. Please try again.");
    } finally {
      if (request === overviewRequest.current) setLoading(false);
    }
  }, [loadStudents]);

  useEffect(() => {
    const overviewGeneration = overviewRequest;
    const rosterGeneration = rosterRequest;
    void loadClasses();
    return () => { overviewGeneration.current++; rosterGeneration.current++; };
  }, [loadClasses]);

  const handleUpdated = (teacher: Employee) => {
    setOverview(current => ({ ...current, teacher }));
    void loadStudents(teacher);
  };
  const classes = overview.teacher?.classes ?? [];
  const studentByEmail = useMemo(() => new Map(students.map((student) => [student.studentEmail, student])), [students]);

  return <MobileTeacherShell title="My classes" showBack>
    <section className="mobile-teacher-content" aria-busy={loading}>
      <p className="mobile-eyebrow">Classroom roster</p>
      <h2 className="mobile-greeting">My classes</h2>
      <p className="mobile-intro">View the students connected to each of your classes.</p>
      {loading ? <div className="mobile-loading" role="status"><CircularProgress size={28} /> Loading your classes</div> : error ? <div className="mobile-error" role="alert">{error} <button type="button" onClick={() => void loadClasses()}>Retry classes</button></div> : <>
        <section aria-label="Student enrollment">
          <button type="button" onClick={() => navigate("/m/teacher/add-student", { state: { studentMode: "existing" } })}>Enroll existing student</button>
          <button type="button" onClick={() => navigate("/m/teacher/add-student", { state: { studentMode: "new" } })}>Create and enroll new student</button>
        </section>
        {rosterLoading && <p role="status">Refreshing student names…</p>}
        {rosterError && <div className="mobile-error" role="alert">{rosterError} <button type="button" onClick={() => overview.teacher && void loadStudents(overview.teacher)}>Retry student names</button></div>}
        {classes.length === 0 ? <div className="mobile-class-empty"><GroupsRoundedIcon /><strong>No classes yet</strong><span>Create a class, then add students to build your roster.</span><button type="button" onClick={() => setShowEditor(true)}>Create your first class</button></div> : <div className="mobile-class-list">{classes.map((classItem) => <article className="mobile-class-card" key={`${classItem.className}-${classItem.classPeriod}`}><div className="mobile-class-card-heading"><div><strong>{classItem.className}</strong><span>{formatClassPeriod(classItem.classPeriod)}</span></div><small>{classItem.classRoster?.length ?? 0} students</small></div><div className="mobile-class-roster">{(classItem.classRoster ?? []).map((email) => { const student = studentByEmail.get(email); return <span key={email}>{student ? `${student.firstName} ${student.lastName}` : email}</span>; })}</div></article>)}</div>}
      </>}
    </section>
    {!loading && !error && overview.teacher && (classes.length > 0 || showEditor) && <ClassUpdate teacher={overview.teacher} setPanelName={() => {}} onUpdated={handleUpdated} />}
  </MobileTeacherShell>;
};

export default MobileTeacherClasses;
