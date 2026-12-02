import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Employee } from "src/types/school";
import { api } from "src/utils/api/http";
import { accountError } from "src/utils/accountAdministration";
import ClassUpdate from "./classUpdate";

export default function AdminClassRosterPage() {
  const { teacherEmail } = useParams();
  const administrator = sessionStorage.getItem("role") === "ADMIN"
    && !!sessionStorage.getItem("email")?.trim();
  const [teacher, setTeacher] = useState<Employee>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setTeacher(undefined);
    setError("");
    if (administrator && teacherEmail) {
      api.get<Employee>(`/employees/v1/employees/email/${encodeURIComponent(teacherEmail)}`)
        .then(response => {
          if (!active) return;
          if (response.data?.email?.toLowerCase() !== teacherEmail.toLowerCase()) throw new Error("Unexpected teacher response");
          setTeacher(response.data);
        })
        .catch(failure => { if (active) setError(accountError(failure)); });
    }
    return () => { active = false; };
  }, [administrator, teacherEmail]);
  if (!administrator) return <p role="alert">Only school administrators can manage accounts.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!teacher || teacher.email.toLowerCase() !== teacherEmail?.toLowerCase()) return <p role="status">Loading teacher classes…</p>;
  return <ClassUpdate teacher={teacher} onUpdated={setTeacher} setPanelName={() => {}} />;
}
