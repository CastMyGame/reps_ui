import { studentRows } from "./studentRows";

test("only the signed-in student's records feed both charts and assignment lists", () => {
  const mine = { studentEmail: "Student@example.test" };
  const rows = [{ studentEmail: "another@example.test" }, mine];
  expect(studentRows(rows, "student@example.test")).toEqual([mine]);
  expect(studentRows(rows, null)).toEqual([]);
  expect(studentRows(rows, "")).toEqual([]);
});
