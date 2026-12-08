import {
  FormEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import axios from "axios";
import { get } from "src/utils/api/api";
import { baseUrl } from "src/utils/jsonData";
import { Employee, Student } from "src/types/school";
import { TeacherOverviewDto } from "src/types/responses";
import {
  classKey,
  CLASS_PERIODS,
  formatClassPeriod,
  requireSavedRoster,
  requireSavedStudent,
  rosterError,
} from "src/utils/roster";
import "./StudentEnrollmentForm.css";
import "./classUpdate.css";

export type EnrollmentMode = "new" | "existing";
interface Props {
  initialMode?: EnrollmentMode;
  initialClassKey?: string;
  onEnrolled?: (teacher: Employee) => void;
  onViewClasses: (selectedClass?: string) => void;
}
const normalized = (email: string) => email.trim().toLowerCase();
const headers = () => ({
  Authorization: `Bearer ${sessionStorage.getItem("Authorization")}`,
});

// Shared form only: desktop and mobile retain their existing navigation and shells.
const StudentEnrollmentForm = ({
  initialMode = "new",
  initialClassKey,
  onEnrolled,
  onViewClasses,
}: Props) => {
  const formId = useId();
  const inputId = (name: string) => `${formId}-${name}`;
  const [mode, setMode] = useState<EnrollmentMode>(initialMode);
  const [students, setStudents] = useState<Student[]>([]);
  const [overview, setOverview] = useState<TeacherOverviewDto>({});
  const [classChoice, setClassChoice] = useState("");
  const [className, setClassName] = useState("");
  const [classPeriod, setClassPeriod] = useState("");
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    email: "",
    grade: "",
  });
  const [existingEmail, setExistingEmail] = useState("");
  const [createdStudent, setCreatedStudent] = useState<Student | null>(null);
  const createdIdentity = useRef<Student | null>(null);
  const inFlight = useRef(false);
  const classesPending = useRef(false);
  const directoryPending = useRef(false);
  const classesRequest = useRef(0);
  const directoryRequest = useRef(0);
  const [classLoading, setClassLoading] = useState(true);
  const [directoryLoading, setDirectoryLoading] = useState(true);
  const [classError, setClassError] = useState("");
  const [directoryError, setDirectoryError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [enrollmentUnconfirmed, setEnrollmentUnconfirmed] = useState(false);
  const [notice, setNotice] = useState("");
  const [success, setSuccess] = useState<{
    student: string;
    classroom: string;
    classKey: string;
  } | null>(null);

  const loadClasses = useCallback(
    async (
      initial = false,
      newClass?: { className: string; classPeriod: string },
    ) => {
      if (!initial && (inFlight.current || classesPending.current)) return;
      const request = ++classesRequest.current;
      classesPending.current = true;
      setClassLoading(true);
      setClassError("");
      try {
        const data: TeacherOverviewDto = await get(
          "DTO/v1/TeacherOverviewData",
        );
        if (!data?.teacher?.email) throw new Error("Missing teacher overview");
        if (request !== classesRequest.current) return;
        setOverview(data);
        const classes = data.teacher.classes ?? [];
        setClassChoice((previous) => {
          if (initial && !previous)
            return initialClassKey && classes.some(c => classKey(c) === initialClassKey)
              ? initialClassKey
              : classes[0] ? classKey(classes[0]) : "NEW";
          if (previous === "NEW") {
            const matches =
              newClass?.className.trim() && newClass.classPeriod.trim()
                ? classes.filter((c) => classKey(c) === classKey(newClass))
                : [];
            return matches.length === 1 ? classKey(matches[0]) : previous;
          }
          return classes.some((c) => classKey(c) === previous) ? previous : "";
        });
        if (!initial) {
          setError("");
          setNotice(
            "Classes reloaded. Check your selection and try enrolling again.",
          );
        }
      } catch {
        if (request === classesRequest.current)
          setClassError(
            "We could not load your classes. Reload them to continue.",
          );
      } finally {
        if (request === classesRequest.current) {
          classesPending.current = false;
          setClassLoading(false);
        }
      }
    },
    [initialClassKey],
  );

  const loadDirectory = useCallback(async (initial = false) => {
    if (!initial && (inFlight.current || directoryPending.current)) return;
    const request = ++directoryRequest.current;
    directoryPending.current = true;
    setDirectoryLoading(true);
    setDirectoryError("");
    try {
      const response = await axios.get(
        `${baseUrl}/student/v1/enrollment-directory`,
        { headers: headers() },
      );
      if (!Array.isArray(response.data))
        throw new Error("Invalid student directory");
      if (request === directoryRequest.current) setStudents(response.data);
    } catch {
      if (request === directoryRequest.current)
        setDirectoryError(
          "We could not load the student list. Try loading it again.",
        );
    } finally {
      if (request === directoryRequest.current) {
        directoryPending.current = false;
        setDirectoryLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const classesGeneration = classesRequest;
    const directoryGeneration = directoryRequest;
    void loadClasses(true);
    void loadDirectory(true);
    return () => {
      classesGeneration.current++;
      directoryGeneration.current++;
    };
  }, [loadClasses, loadDirectory]);

  const classes = overview.teacher?.classes ?? [];
  const selectedStudent = students.find(
    (s) => s.studentEmail === existingEmail,
  );
  const isNewClass = classChoice === "NEW";
  const defaultChoice = initialClassKey && classes.some(c => classKey(c) === initialClassKey)
    ? initialClassKey
    : classes[0] ? classKey(classes[0]) : "NEW";
  const hasDraft = !!(createdStudent || existingEmail || className || classPeriod || Object.values(form).some(Boolean)
    || mode !== initialMode || (classChoice && classChoice !== defaultChoice));

  useEffect(() => {
    if ((!hasDraft || success) && !submitting) return;
    const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [hasDraft, success, submitting]);

  const leaveForm = () => {
    if (inFlight.current) return;
    const prompt = createdStudent
      ? "The student record was saved. Leave without finishing enrollment?"
      : "Leave this form and discard your unsaved changes?";
    if (hasDraft && !window.confirm(prompt)) return;
    onViewClasses(classes.some(c => classKey(c) === classChoice) ? classChoice : undefined);
  };
  const updateField = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      inFlight.current ||
      classesPending.current ||
      classError ||
      !overview.teacher?.email ||
      success
    )
      return;
    if (
      mode === "existing" &&
      (directoryPending.current || directoryError || !selectedStudent)
    ) {
      setError("Choose an existing student from the loaded student list.");
      return;
    }
    const savedStudent = createdIdentity.current;
    if (
      mode === "new" &&
      !savedStudent &&
      (!form.firstName.trim() ||
        !form.lastName.trim() ||
        !form.email.trim() ||
        !form.grade)
    ) {
      setError("Enter the student's first name, last name, email and grade.");
      return;
    }
    const matchingClasses = classes.filter((c) => classKey(c) === classChoice);
    if (!isNewClass && matchingClasses.length > 1) {
      setError(
        "More than one saved class has this name and period. Ask your school administrator to review the class list.",
      );
      return;
    }
    const selectedClass = matchingClasses[0];
    const identity = isNewClass
      ? { className: className.trim(), classPeriod: classPeriod.trim() }
      : selectedClass;
    if (!identity?.className || !identity.classPeriod) {
      setError("Choose a class or enter a new class name and period.");
      return;
    }
    const email = normalized(
      savedStudent?.studentEmail ??
        (mode === "existing" ? selectedStudent!.studentEmail : form.email),
    );
    inFlight.current = true;
    setSubmitting(true);
    setError("");
    setNotice("");
    let ready = mode === "existing" || !!savedStudent;
    try {
      if (mode === "new" && !savedStudent) {
        const created = await axios.post(
          `${baseUrl}/student/v1/newStudent`,
          {
            firstName: form.firstName.trim(),
            lastName: form.lastName.trim(),
            grade: form.grade,
            studentEmail: email,
            parentEmail: "",
            parentPhoneNumber: "",
            studentPhoneNumber: "",
            address: "",
            guidanceEmail: "",
            school:
              overview.school?.schoolName ||
              sessionStorage.getItem("schoolName") ||
              "",
          },
          { headers: headers() },
        );
        requireSavedStudent(created.data);
        if (normalized(created.data.student.studentEmail) !== email)
          throw new Error("Student identity was not confirmed");
        createdIdentity.current = created.data.student;
        setCreatedStudent(created.data.student);
        ready = true;
      }
      const roster = [...(selectedClass?.classRoster ?? [])];
      const alreadyEnrolled = roster.some(
        (value) => normalized(value) === email,
      );
      if (!alreadyEnrolled) roster.push(email);
      let updated = overview.teacher;
      // A refreshed roster may already confirm a save whose response was lost.
      if (isNewClass || !alreadyEnrolled) {
        const enrolled = await axios.put(
          `${baseUrl}/employees/v1/updateClass/${encodeURIComponent(overview.teacher.email)}`,
          {
            expectedRosterRevision: overview.teacher.rosterRevision ?? 0,
            createOnly: isNewClass,
            classToUpdate: {
              className: identity.className,
              classPeriod: identity.classPeriod,
              classRoster: roster,
            },
          },
          { headers: headers() },
        );
        requireSavedRoster(enrolled.data, identity, roster);
        if (
          normalized(enrolled.data.email) !== normalized(overview.teacher.email)
        )
          throw new Error("Teacher identity was not confirmed");
        updated = enrolled.data;
      }
      setOverview((current) => ({ ...current, teacher: updated }));
      onEnrolled?.(updated);
      const person = createdIdentity.current ?? selectedStudent;
      setSuccess({
        student:
          `${person?.firstName ?? form.firstName} ${person?.lastName ?? form.lastName}`.trim(),
        classroom: `${identity.className} · ${formatClassPeriod(identity.classPeriod)}`,
        classKey: classKey(identity),
      });
    } catch (requestError) {
      setEnrollmentUnconfirmed(ready);
      setError(
        `${
          ready
            ? "The student record is available, but enrollment was not confirmed. Reload classes and retry. "
            : "Student creation was not confirmed. Check the student list before trying again. "
        }${rosterError(requestError)}`,
      );
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  };

  if (success)
    return (
      <div className="student-enrollment student-enrollment-success">
        <h2>All set</h2>
        <p>
          {success.student} is enrolled in {success.classroom}.
        </p>
        <button
          type="button"
          className="class-management-primary"
          onClick={() => onViewClasses(success.classKey)}
        >
          View my classes
        </button>
      </div>
    );

  return (
    <div className="student-enrollment">
      <div className="student-enrollment-heading">
        <h2>Add a student</h2>
        <button type="button" disabled={submitting} onClick={leaveForm}>Back to Classes</button>
      </div>
      <p>Choose a student and a class. Fields marked * are required.</p>
      {classLoading && <p role="status">Loading classes…</p>}
      {classError && <p role="alert">{classError}</p>}
      {mode === "existing" && directoryLoading && <p role="status">Loading student list…</p>}
      {mode === "existing" && directoryError && <p role="alert">{directoryError}</p>}
      {mode === "existing" &&
        !directoryLoading &&
        !directoryError &&
        students.length === 0 && (
          <p>
            No students are available in this list. Choose Create new student or
            ask your school administrator.
          </p>
        )}
      <form className="mobile-form student-enrollment-form" onSubmit={submit}>
        <fieldset
          disabled={submitting}
          style={{ border: 0, padding: 0, minWidth: 0 }}
        >
          <label htmlFor={inputId("student-option")}>
            Student option<span aria-hidden="true"> *</span>
            <select
              id={inputId("student-option")}
              aria-label="Student option"
              required
              value={mode}
              disabled={!!createdStudent}
              onChange={(e) => {
                setMode(e.target.value as EnrollmentMode);
                setError("");
              }}
            >
              <option value="new">Create new student</option>
              <option value="existing">Enroll existing student</option>
            </select>
          </label>
          {mode === "existing" ? (
            <label htmlFor={inputId("existing-student")}>
              Existing student<span aria-hidden="true"> *</span>
              <select
                id={inputId("existing-student")}
                aria-label="Existing student"
                required
                value={existingEmail}
                disabled={directoryLoading || !!directoryError}
                onChange={(e) => setExistingEmail(e.target.value)}
              >
                <option value="">Choose a student</option>
                {students.map((s) => (
                  <option key={s.studentEmail} value={s.studentEmail}>
                    {s.firstName} {s.lastName} · {s.studentEmail}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <fieldset
              disabled={!!createdStudent}
              style={{ border: 0, padding: 0, minWidth: 0 }}
            >
              <label htmlFor={inputId("first-name")}>
                First name<span aria-hidden="true"> *</span>
                <input
                  id={inputId("first-name")}
                  aria-label="First name"
                  required
                  value={form.firstName}
                  onChange={(e) => updateField("firstName", e.target.value)}
                />
              </label>
              <label htmlFor={inputId("last-name")}>
                Last name<span aria-hidden="true"> *</span>
                <input
                  id={inputId("last-name")}
                  aria-label="Last name"
                  required
                  value={form.lastName}
                  onChange={(e) => updateField("lastName", e.target.value)}
                />
              </label>
              <label htmlFor={inputId("student-email")}>
                Student email<span aria-hidden="true"> *</span>
                <input
                  id={inputId("student-email")}
                  aria-label="Student email"
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                />
              </label>
              <label htmlFor={inputId("grade")}>
                Grade<span aria-hidden="true"> *</span>
                <select
                  id={inputId("grade")}
                  aria-label="Grade"
                  required
                  value={form.grade}
                  onChange={(e) => updateField("grade", e.target.value)}
                >
                  <option value="">Choose a grade</option>
                  {["8", "9", "10", "11", "12"].map((grade) => (
                    <option key={grade} value={grade}>
                      {grade}
                    </option>
                  ))}
                </select>
              </label>
            </fieldset>
          )}
          <label htmlFor={inputId("class")}>
            Class<span aria-hidden="true"> *</span>
            <select
              id={inputId("class")}
              aria-label="Class"
              required
              value={classChoice}
              disabled={classLoading || !!classError}
              onChange={(e) => setClassChoice(e.target.value)}
            >
              <option value="">Choose a class</option>
              {classes.map((item) => (
                <option key={classKey(item)} value={classKey(item)}>
                  {item.className} · {formatClassPeriod(item.classPeriod)}
                </option>
              ))}
              <option value="NEW">Create a new class</option>
            </select>
          </label>
          {isNewClass && (
            <>
              <label htmlFor={inputId("new-class-name")}>
                New class name<span aria-hidden="true"> *</span>
                <input
                  id={inputId("new-class-name")}
                  aria-label="New class name"
                  required
                  disabled={classLoading}
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Algebra I"
                />
              </label>
              <label htmlFor={inputId("class-period")}>
                Class period<span aria-hidden="true"> *</span>
                <select
                  id={inputId("class-period")}
                  aria-label="Class period"
                  required
                  disabled={classLoading}
                  value={classPeriod}
                  onChange={(e) => setClassPeriod(e.target.value)}
                >
                  <option value="">Choose a period</option>
                  {CLASS_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {formatClassPeriod(p)}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {createdStudent && (
            <p role="status">
              Student record saved: {createdStudent.studentEmail}. You can retry enrollment.
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
          {error && (
            <p role="alert" className="mobile-error">
              {error}
            </p>
          )}
          <div className="class-management-actions">
            <button
              className="class-management-primary"
              type="submit"
              disabled={
                submitting ||
                classLoading ||
                !!classError ||
                !overview.teacher?.email ||
                (mode === "existing" && (directoryLoading || !!directoryError))
              }
            >
              {submitting ? "Saving…" : createdStudent ? "Retry enrollment" : "Add student to class"}
            </button>
            <button type="button" className="class-management-secondary" onClick={leaveForm}>Cancel</button>
            {(classError || enrollmentUnconfirmed) && (
              <button type="button" disabled={submitting || classLoading}
                onClick={() => void loadClasses(false, { className, classPeriod })}>
                Reload classes for retry
              </button>
            )}
            {mode === "existing" && directoryError && (
              <button type="button" disabled={submitting || directoryLoading} onClick={() => void loadDirectory()}>
                Retry student list
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </div>
  );
};
export default StudentEnrollmentForm;
