import { requireSavedStudent } from "./roster";

const enrollmentIdentity = {
  studentIdNumber: "saved-student",
  studentEmail: "child@example.test",
  firstName: "Synthetic",
  lastName: "Child",
  school: "Synthetic school",
  tenantSchoolId: "same-school",
};

test("accepts a successful enrollment-only retry without private profile fields", () => {
  expect(() =>
    requireSavedStudent({ error: "", student: enrollmentIdentity }),
  ).not.toThrow();
});

test("rejects a backend error even when a student identity is present", () => {
  expect(() =>
    requireSavedStudent({
      error: "Student creation failed",
      student: enrollmentIdentity,
    }),
  ).toThrow(/not confirmed/);
});
