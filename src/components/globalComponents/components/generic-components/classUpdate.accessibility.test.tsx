import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios from "axios";
import ClassUpdate from "./classUpdate";
import { classKey } from "src/utils/roster";

jest.mock("axios");
jest.mock("src/utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const student = {
  studentEmail: "child@school.test",
  firstName: "Synthetic",
  lastName: "Child",
};
const first = {
  className: "Science",
  classPeriod: "period1",
  classRoster: [student.studentEmail],
};
const second = { ...first, classPeriod: "period2", classRoster: [] };
const teacher = () =>
  ({
    email: "teacher@school.test",
    rosterRevision: 4,
    classes: [first, second],
  }) as any;
beforeEach(() => {
  jest.resetAllMocks();
  (axios.get as jest.Mock).mockResolvedValue({ data: [student] });
});
afterEach(async () => {
  await act(async () => {});
});
function associated(
  name: string,
  scope: Pick<typeof screen, "getByLabelText"> = screen,
) {
  const control = scope.getByLabelText(name, { exact: true }) as
    | HTMLInputElement
    | HTMLSelectElement;
  expect(control).toHaveAccessibleName(name);
  expect(control.labels).toHaveLength(1);
  expect(control.labels![0].htmlFor).toBe(control.id);
  expect(control.labels![0].control).toBe(control);
  expect(control.labels![0]).toHaveClass("class-roster-editor__label");
  expect(control).toHaveClass("class-roster-editor__control");
  return control;
}

test("populated class labels and selected names remain associated while switching periods", async () => {
  render(<ClassUpdate teacher={teacher()} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  const select = associated("Select Class") as HTMLSelectElement;
  expect(select.closest(".class-roster-editor")).toBeInTheDocument();
  expect(select.selectedOptions[0].textContent).toBe("Science · Period 1");
  await userEvent.selectOptions(select, classKey(second));
  expect(select.selectedOptions[0].textContent).toBe("Science · Period 2");
  expect(
    screen.queryByRole("button", { name: "Remove" }),
  ).not.toBeInTheDocument();
  await userEvent.selectOptions(select, classKey(first));
  expect(
    await screen.findByRole("button", { name: "Remove" }),
  ).toBeInTheDocument();
});

test("empty class name and period labels keep stable IDs through native selections and rerender", async () => {
  const value = { ...teacher(), classes: [] };
  const view = render(<ClassUpdate teacher={value} setPanelName={jest.fn()} />);
  await waitFor(() => expect(associated("Select Class")).toHaveValue("new"));
  const ids = ["Select Class", "Class Name", "Class period"].map(
    (name) => associated(name).id,
  );
  expect(
    (
      screen.getByRole("option", {
        name: "Create New Class",
      }) as HTMLOptionElement
    ).selected,
  ).toBe(true);
  await userEvent.selectOptions(associated("Class period"), "period2");
  expect(
    (associated("Class period") as HTMLSelectElement).selectedOptions[0]
      .textContent,
  ).toBe("Period 2");
  view.rerender(<ClassUpdate teacher={value} setPanelName={jest.fn()} />);
  expect(
    ["Select Class", "Class Name", "Class period"].map((name) => associated(name).id),
  ).toEqual(ids);
});

test("keyboard tab order and input editing retain the existing native control behavior", async () => {
  render(
    <ClassUpdate
      teacher={{ ...teacher(), classes: [] }}
      setPanelName={jest.fn()}
    />,
  );
  await screen.findByLabelText("Class Name");
  associated("Select Class").focus();
  await userEvent.tab();
  expect(associated("Class Name")).toHaveFocus();
  await userEvent.type(associated("Class Name"), "Keyboard class");
  await userEvent.tab();
  expect(associated("Class period")).toHaveFocus();
  await userEvent.selectOptions(associated("Class period"), "period1");
  expect(associated("Class Name")).toHaveValue("Keyboard class");
  expect(associated("Class period")).toHaveValue("period1");
});

test("disabled save and failed validation retain labels, selected values and editable draft", async () => {
  let finish!: (response: any) => void;
  (axios.put as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    }),
  );
  render(
    <ClassUpdate
      teacher={{ ...teacher(), classes: [] }}
      setPanelName={jest.fn()}
    />,
  );
  await screen.findByLabelText("Class Name");
  await userEvent.type(associated("Class Name"), "   ");
  await userEvent.selectOptions(associated("Class period"), "period2");
  await userEvent.click(screen.getByRole("button", { name: "Create Class" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Class name and period are required",
  );
  await userEvent.clear(associated("Class Name"));
  await userEvent.type(associated("Class Name"), "Draft class");
  await userEvent.click(screen.getByRole("button", { name: "Create Class" }));
  for (const name of ["Select Class", "Class Name", "Class period"])
    expect(associated(name)).toBeDisabled();
  expect(associated("Class period")).toHaveValue("period2");
  await act(async () => {
    finish({
      data: {
        ...teacher(),
        rosterRevision: 5,
        classes: [
          { className: "Draft class", classPeriod: "period2", classRoster: [] },
        ],
      },
    });
  });
  expect(screen.getByRole("status")).toHaveTextContent("Class created");
  expect(associated("Select Class")).toBeEnabled();
});

test("adding a student and saving the selected period preserves the roster API payload", async () => {
  const value = teacher();
  (axios.put as jest.Mock).mockImplementation((_url, payload) =>
    Promise.resolve({
      data: {
        ...value,
        rosterRevision: 5,
        classes: [first, payload.classToUpdate],
      },
    }),
  );
  render(<ClassUpdate teacher={value} setPanelName={jest.fn()} />);
  await screen.findByText(/Synthetic/);
  await userEvent.selectOptions(associated("Select Class"), classKey(second));
  const search = screen.getByLabelText("Select or Search for a Student");
  await userEvent.type(search, "Synthetic");
  await userEvent.click(
    await screen.findByRole("option", { name: /Synthetic Child/ }),
  );
  await userEvent.click(screen.getByRole("button", { name: "Add Student" }));
  await userEvent.click(screen.getByRole("button", { name: "Save Roster" }));
  await screen.findByText("Roster saved.");
  expect(axios.put).toHaveBeenCalledWith(
    expect.any(String),
    {
      expectedRosterRevision: 4,
      createOnly: false,
      classToUpdate: { ...second, classRoster: [student.studentEmail] },
    },
    expect.anything(),
  );
});

test("multiple class editors do not reuse native control IDs", async () => {
  const { container } = render(
    <>
      <ClassUpdate
        teacher={{ ...teacher(), classes: [] }}
        setPanelName={jest.fn()}
      />
      <ClassUpdate
        teacher={{ ...teacher(), classes: [] }}
        setPanelName={jest.fn()}
      />
    </>,
  );
  await act(async () => {});
  const ids = Array.from(
    container.querySelectorAll(".class-roster-editor"),
  ).flatMap((editor) =>
    ["Select Class", "Class Name", "Class period"].map(
      (name) => associated(name, within(editor as HTMLElement)).id,
    ),
  );
  expect(new Set(ids).size).toBe(ids.length);
});
