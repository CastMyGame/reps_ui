import { useLocation, useNavigate } from "react-router-dom";
import StudentEnrollmentForm from "../../globalComponents/components/generic-components/StudentEnrollmentForm";
import MobileTeacherShell from "./MobileTeacherShell";
import "../mobile.css";

const MobileTeacherAddStudent = () => {
  const navigate = useNavigate();
  const location = useLocation();
  return (
    <MobileTeacherShell title="Add student" showBack>
      <StudentEnrollmentForm
        initialMode={
          location.state?.studentMode === "existing" ? "existing" : "new"
        }
        onViewClasses={() => navigate("/m/teacher/classes")}
      />
    </MobileTeacherShell>
  );
};
export default MobileTeacherAddStudent;
