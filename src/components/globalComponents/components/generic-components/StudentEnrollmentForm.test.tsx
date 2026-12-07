import { StrictMode } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import { get } from "src/utils/api/api";
import { classKey } from "src/utils/roster";
import StudentEnrollmentForm from "./StudentEnrollmentForm";
jest.mock("axios");
jest.mock("src/utils/api/api", () => ({ get: jest.fn() }));
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const student = {
  firstName: "Synthetic",
  lastName: "Child",
  studentEmail: "child@school.test",
  grade: "8",
};
const classroom = {
  className: "Math",
  classPeriod: "period1",
  classRoster: [] as string[],
};
const teacher = {
  email: "teacher@school.test",
  rosterRevision: 2,
  classes: [classroom],
};
const overview = { teacher, school: { schoolName: "Synthetic school" } };
const savedTeacher = (
  classes = [{ ...classroom, classRoster: [student.studentEmail] }],
) => ({ ...teacher, rosterRevision: 3, classes });
beforeEach(() => {
  jest.resetAllMocks();
  sessionStorage.setItem("Authorization", "synthetic-token");
  (get as jest.Mock).mockResolvedValue(overview);
  (axios.get as jest.Mock).mockResolvedValue({ data: [student] });
  (axios.post as jest.Mock).mockResolvedValue({ data: { student } });
  (axios.put as jest.Mock).mockResolvedValue({ data: savedTeacher() });
});
async function fillNew() {
  fireEvent.change(screen.getByLabelText("First name"), {
    target: { value: student.firstName },
  });
  fireEvent.change(screen.getByLabelText("Last name"), {
    target: { value: student.lastName },
  });
  fireEvent.change(screen.getByLabelText("Student email"), {
    target: { value: student.studentEmail },
  });
  fireEvent.change(screen.getByLabelText("Grade"), {
    target: { value: student.grade },
  });
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Add student to class" }),
    ).toBeEnabled(),
  );
}

test("creation precedes enrollment and repeated submits are blocked during both requests", async () => {
  let finishCreation!: (response: any) => void;
  let finishEnrollment!: (response: any) => void;
  (axios.post as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      finishCreation = resolve;
    }),
  );
  (axios.put as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      finishEnrollment = resolve;
    }),
  );
  const onEnrolled = jest.fn();
  render(
    <StudentEnrollmentForm onEnrolled={onEnrolled} onViewClasses={jest.fn()} />,
  );
  await fillNew();
  const form = screen
    .getByRole("button", { name: "Add student to class" })
    .closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).not.toHaveBeenCalled();
  expect(screen.getByLabelText("First name")).toBeDisabled();
  await act(async () => {
    finishCreation({ data: { student } });
  });
  fireEvent.submit(form);
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Saving…" })).toBeDisabled();
  await act(async () => {
    finishEnrollment({ data: savedTeacher() });
  });
  expect(screen.getByText("All set")).toBeInTheDocument();
  expect(onEnrolled).toHaveBeenCalledWith(savedTeacher());
});

test("a lost creation response can be retried with an enrollment-only acknowledgement", async () => {
  const enrollmentIdentity = {
    studentIdNumber: "saved-student",
    studentEmail: student.studentEmail,
    firstName: student.firstName,
    lastName: student.lastName,
    school: overview.school.schoolName,
  };
  (axios.post as jest.Mock)
    .mockRejectedValueOnce(new Error("creation response lost"))
    .mockResolvedValueOnce({ data: { error: "", student: enrollmentIdentity } });
  const onEnrolled = jest.fn();
  render(
    <StudentEnrollmentForm onEnrolled={onEnrolled} onViewClasses={jest.fn()} />,
  );
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Student creation was not confirmed",
  );
  expect(axios.put).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Student email")).toHaveValue(student.studentEmail);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Add student to class" })).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  expect(await screen.findByText("All set")).toBeInTheDocument();
  expect(screen.getByText(/Synthetic Child is enrolled in/)).toBeInTheDocument();
  expect(axios.post).toHaveBeenCalledTimes(2);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenLastCalledWith(
    expect.stringContaining("/employees/v1/updateClass/"),
    expect.objectContaining({
      expectedRosterRevision: teacher.rosterRevision,
      createOnly: false,
      classToUpdate: { ...classroom, classRoster: [student.studentEmail] },
    }),
    expect.anything(),
  );
  expect(onEnrolled).toHaveBeenCalledWith(savedTeacher());
});

test("confirmed creation survives enrollment failure and reload; retry merges the latest roster without recreating", async () => {
  const otherEmail = "existing@school.test";
  (axios.put as jest.Mock)
    .mockRejectedValueOnce({ response: { status: 409 } })
    .mockResolvedValue({
      data: savedTeacher([
        { ...classroom, classRoster: [otherEmail, student.studentEmail] },
      ]),
    });
  (get as jest.Mock).mockResolvedValueOnce(overview).mockResolvedValue({
    ...overview,
    teacher: {
      ...teacher,
      rosterRevision: 7,
      classes: [{ ...classroom, classRoster: [otherEmail] }],
    },
  });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "enrollment was not confirmed",
  );
  expect(screen.getByLabelText("Student email")).toHaveValue(
    student.studentEmail,
  );
  expect(screen.getByLabelText("Student email")).toBeDisabled();
  expect(screen.getByLabelText("Student option")).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Reload classes for retry" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Retry enrollment" }),
    ).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry enrollment" }));
  await screen.findByText("All set");
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenLastCalledWith(
    expect.any(String),
    expect.objectContaining({
      expectedRosterRevision: 7,
      createOnly: false,
      classToUpdate: {
        ...classroom,
        classRoster: [otherEmail, student.studentEmail],
      },
    }),
    expect.anything(),
  );
});

test("lost new-class enrollment response is confirmed by reload without duplicate creation or roster writes", async () => {
  (get as jest.Mock)
    .mockResolvedValueOnce({
      ...overview,
      teacher: { ...teacher, classes: [] },
    })
    .mockResolvedValue({ ...overview, teacher: savedTeacher() });
  (axios.put as jest.Mock).mockRejectedValue(new Error("response lost"));
  const onEnrolled = jest.fn();
  render(
    <StudentEnrollmentForm onEnrolled={onEnrolled} onViewClasses={jest.fn()} />,
  );
  await fillNew();
  fireEvent.change(screen.getByLabelText("New class name"), {
    target: { value: "Math" },
  });
  fireEvent.change(screen.getByLabelText("Class period"), {
    target: { value: "period1" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  fireEvent.click(
    screen.getByRole("button", { name: "Reload classes for retry" }),
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Class")).toHaveValue(classKey(classroom)),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry enrollment" }));
  await screen.findByText("All set");
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledTimes(1);
  expect(onEnrolled).toHaveBeenCalledWith(savedTeacher());
});

test("failed creation retains the new-student draft across mode changes and never enrolls", async () => {
  (axios.post as jest.Mock).mockResolvedValue({
    data: { error: "Creation failed", student: null },
  });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "creation was not confirmed",
  );
  fireEvent.change(screen.getByLabelText("Student option"), {
    target: { value: "existing" },
  });
  fireEvent.change(screen.getByLabelText("Student option"), {
    target: { value: "new" },
  });
  expect(screen.getByLabelText("Student email")).toHaveValue(
    student.studentEmail,
  );
  expect(screen.getByLabelText("First name")).toHaveValue(student.firstName);
  expect(screen.getByLabelText("Grade")).toHaveValue(student.grade);
  expect(axios.put).not.toHaveBeenCalled();
});

test("existing-student directory errors block enrollment and retry preserves the new-student draft", async () => {
  (axios.get as jest.Mock)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue({ data: [student] });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.change(screen.getByLabelText("Student option"), {
    target: { value: "existing" },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "could not load the student list",
  );
  expect(
    screen.getByRole("button", { name: "Add student to class" }),
  ).toBeDisabled();
  fireEvent.click(screen.getByRole("button", { name: "Retry student list" }));
  await waitFor(() =>
    expect(screen.getByLabelText("Existing student")).toBeEnabled(),
  );
  fireEvent.change(screen.getByLabelText("Existing student"), {
    target: { value: student.studentEmail },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByText("All set");
  expect(axios.post).not.toHaveBeenCalled();
});

test("class reload blocks overlapping saves and preserves student and new-class entries", async () => {
  let finish!: (value: any) => void;
  (get as jest.Mock)
    .mockResolvedValueOnce({
      ...overview,
      teacher: { ...teacher, classes: [] },
    })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
  (axios.put as jest.Mock).mockRejectedValueOnce({ response: { status: 409 } });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.change(screen.getByLabelText("New class name"), {
    target: { value: "Draft class" },
  });
  fireEvent.change(screen.getByLabelText("Class period"), {
    target: { value: "period2" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  const reload = screen.getByRole("button", {
    name: "Reload classes for retry",
  });
  const form = reload.closest("form")!;
  fireEvent.click(reload);
  fireEvent.click(reload);
  fireEvent.submit(form);
  expect(get).toHaveBeenCalledTimes(2);
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledTimes(1);
  await act(async () => {
    finish({ ...overview, teacher: { ...teacher, classes: [] } });
  });
  expect(screen.getByLabelText("New class name")).toHaveValue("Draft class");
  expect(screen.getByLabelText("Class period")).toHaveValue("period2");
  expect(screen.getByLabelText("Student email")).toHaveValue(
    student.studentEmail,
  );
});

test("clean Back to Classes keeps the supplied class and shows no recovery buttons", async () => {
  const second = { ...classroom, className: "Science", classPeriod: "period2" };
  (get as jest.Mock).mockResolvedValue({ ...overview, teacher: { ...teacher, classes: [classroom, second] } });
  const onViewClasses = jest.fn();
  const confirm = jest.spyOn(window, "confirm");
  try {
    render(<StudentEnrollmentForm initialClassKey={classKey(second)} onViewClasses={onViewClasses} />);
    await screen.findByRole("option", { name: "Science · Period 2", selected: true });
    expect(screen.queryByRole("button", { name: "Reload classes for retry" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry student list" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Back to Classes" }));
    expect(confirm).not.toHaveBeenCalled();
    expect(onViewClasses).toHaveBeenCalledWith(classKey(second));
    expect(axios.post).not.toHaveBeenCalled();
    expect(axios.put).not.toHaveBeenCalled();
  } finally {
    confirm.mockRestore();
  }
});

test.each(["Back to Classes", "Cancel"])("%s protects a draft and leaves without saving on confirmation", async name => {
  const onViewClasses = jest.fn();
  const confirm = jest.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
  try {
    render(<StudentEnrollmentForm onViewClasses={onViewClasses} />);
    await fillNew();
    fireEvent.click(screen.getByRole("button", { name }));
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("discard your unsaved changes"));
    expect(onViewClasses).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Student email")).toHaveValue(student.studentEmail);
    fireEvent.click(screen.getByRole("button", { name }));
    expect(onViewClasses).toHaveBeenCalledWith(classKey(classroom));
    expect(axios.post).not.toHaveBeenCalled();
    expect(axios.put).not.toHaveBeenCalled();
  } finally {
    confirm.mockRestore();
  }
});

test("missing overview fails safely with retry rather than falling back to session teacher identity", async () => {
  (get as jest.Mock).mockResolvedValueOnce({}).mockResolvedValue(overview);
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "could not load your classes",
  );
  expect(
    screen.getByRole("button", { name: "Add student to class" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Reload classes for retry" }),
  );
  await fillNew();
  fireEvent.change(screen.getByLabelText("Class"), {
    target: { value: classKey(classroom) },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByText("All set");
});

test("malformed enrollment acknowledgement retains created identity for enrollment-only retry", async () => {
  (axios.put as jest.Mock)
    .mockResolvedValueOnce({ data: {} })
    .mockResolvedValue({ data: savedTeacher() });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry enrollment" }));
  await screen.findByText("All set");
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("strict-mode initialization completes and does not leave the form permanently loading", async () => {
  render(
    <StrictMode>
      <StudentEnrollmentForm onViewClasses={jest.fn()} />
    </StrictMode>,
  );
  await fillNew();
  expect(screen.getByLabelText("Class")).toHaveValue(classKey(classroom));
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByText("All set");
  expect(axios.post).toHaveBeenCalledTimes(1);
});

test("failed class reload retains the created identity and blocks retries until classes reload successfully", async () => {
  (get as jest.Mock)
    .mockResolvedValueOnce(overview)
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(overview);
  (axios.put as jest.Mock)
    .mockRejectedValueOnce({ response: { status: 409 } })
    .mockResolvedValue({ data: savedTeacher() });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  fireEvent.click(
    screen.getByRole("button", { name: "Reload classes for retry" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Reload classes for retry" }),
    ).toBeEnabled(),
  );
  expect(
    screen.getByRole("button", { name: "Retry enrollment" }),
  ).toBeDisabled();
  expect(screen.getByLabelText("Student email")).toHaveValue(
    student.studentEmail,
  );
  expect(screen.getByLabelText("Student email")).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Reload classes for retry" }),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Retry enrollment" }),
    ).toBeEnabled(),
  );
  fireEvent.click(screen.getByRole("button", { name: "Retry enrollment" }));
  await screen.findByText("All set");
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.put).toHaveBeenCalledTimes(2);
});

test("an existing enrollment is confirmed without modifying the saved roster", async () => {
  const saved = savedTeacher();
  (get as jest.Mock).mockResolvedValue({ ...overview, teacher: saved });
  const onEnrolled = jest.fn();
  render(
    <StudentEnrollmentForm
      initialMode="existing"
      onEnrolled={onEnrolled}
      onViewClasses={jest.fn()}
    />,
  );
  await waitFor(() =>
    expect(screen.getByLabelText("Existing student")).toBeEnabled(),
  );
  fireEvent.change(screen.getByLabelText("Existing student"), {
    target: { value: student.studentEmail },
  });
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByText("All set");
  expect(onEnrolled).toHaveBeenCalledWith(saved);
  expect(axios.post).not.toHaveBeenCalled();
  expect(axios.put).not.toHaveBeenCalled();
  expect(saved.classes[0].classRoster).toEqual([student.studentEmail]);
});

test("a creation acknowledgement for a different identifier is not used for enrollment", async () => {
  (axios.post as jest.Mock).mockResolvedValue({
    data: { student: { ...student, studentEmail: "different@school.test" } },
  });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "creation was not confirmed",
  );
  expect(axios.put).not.toHaveBeenCalled();
  expect(screen.getByLabelText("Student email")).toHaveValue(
    student.studentEmail,
  );
  expect(screen.queryByText("All set")).not.toBeInTheDocument();
});

const newLabels = [
  "Student option",
  "First name",
  "Last name",
  "Student email",
  "Grade",
  "Class",
  "New class name",
  "Class period",
];
function associatedControl(name: string, scope = screen) {
  const control = scope.getByLabelText(name, {
    exact: true,
  }) as HTMLInputElement;
  expect(control).toHaveAccessibleName(name);
  expect(control.id).not.toBe("");
  expect(control.labels).toHaveLength(1);
  expect(control.labels![0].htmlFor).toBe(control.id);
  expect(control.labels![0].control).toBe(control);
  expect(control.labels![0].firstChild?.textContent?.trim()).toBe(name);
  return control;
}

test("nested new/existing class and student labels have exact accessible names and stable associations", async () => {
  (get as jest.Mock).mockResolvedValue({
    ...overview,
    teacher: { ...teacher, classes: [] },
  });
  const view = render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await waitFor(() =>
    expect(screen.getByLabelText("Class")).toHaveValue("NEW"),
  );
  const ids = newLabels.map((name) => associatedControl(name).id);
  expect(screen.getByLabelText("First name").closest("form")).toHaveClass(
    "student-enrollment-form",
  );
  expect(
    screen.getByLabelText("First name").closest("fieldset")?.parentElement
      ?.tagName,
  ).toBe("FIELDSET");
  view.rerender(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  expect(newLabels.map((name) => associatedControl(name).id)).toEqual(ids);
  fireEvent.change(screen.getByLabelText("Student option"), {
    target: { value: "existing" },
  });
  associatedControl("Existing student");
  fireEvent.change(screen.getByLabelText("Student option"), {
    target: { value: "new" },
  });
  expect(newLabels.map((name) => associatedControl(name).id)).toEqual(ids);
});

test("multiple enrollment forms cannot associate labels with another instance's controls", async () => {
  const { container } = render(
    <>
      <StudentEnrollmentForm onViewClasses={jest.fn()} />
      <StudentEnrollmentForm onViewClasses={jest.fn()} />
    </>,
  );
  await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  await act(async () => {});
  const forms = Array.from(container.querySelectorAll("form"));
  const ids = forms.flatMap((form) =>
    [
      "Student option",
      "First name",
      "Last name",
      "Student email",
      "Grade",
      "Class",
    ].map((name) => associatedControl(name, within(form) as typeof screen).id),
  );
  expect(new Set(ids).size).toBe(ids.length);
});

test("keyboard tab order follows the existing labeled student inputs", async () => {
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Add student to class" }),
    ).toBeEnabled(),
  );
  screen.getByLabelText("Student option").focus();
  for (const name of [
    "First name",
    "Last name",
    "Student email",
    "Grade",
    "Class",
  ]) {
    userEvent.tab();
    expect(associatedControl(name)).toHaveFocus();
  }
});

test("disabled recovery fields and enrollment error retain their label associations", async () => {
  (axios.put as jest.Mock).mockRejectedValue({ response: { status: 409 } });
  render(<StudentEnrollmentForm onViewClasses={jest.fn()} />);
  await fillNew();
  const id = associatedControl("Student email").id;
  fireEvent.click(screen.getByRole("button", { name: "Add student to class" }));
  await screen.findByRole("alert");
  expect(associatedControl("Student email")).toBeDisabled();
  expect(associatedControl("Student email").id).toBe(id);
  expect(associatedControl("First name")).toBeDisabled();
  expect(associatedControl("Grade")).toBeDisabled();
  expect(associatedControl("Class")).toBeEnabled();
});
