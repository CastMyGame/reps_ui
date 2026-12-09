import { render, screen } from "@testing-library/react";
import type { TeacherDto } from "src/types/responses";
import { TotalReferralByWeek } from "./referralsByWeek";

jest.mock("echarts-for-react", () => ({
  __esModule: true,
  default: ({ option }: { option: { series: { name: string; data: number[] }[] } }) => (
    <div>
      {option.series.map(({ name, data }) => (
        <span key={name}>{name}: {data.reduce((sum, value) => sum + value, 0)}</span>
      ))}
    </div>
  ),
}));

test("counts Academic Concern separately from teacher-managed discipline", () => {
  const referrals: TeacherDto[] = ["Academic Concern", "Dress Code"].map(infractionName => ({
    studentEmail: "student@example.test",
    studentFirstName: "Synthetic",
    studentLastName: "Student",
    teacherEmail: "teacher@example.test",
    infractionName,
    timeCreated: new Date(),
    infractionDescription: ["Synthetic referral"],
    classPeriod: "1",
    status: infractionName === "Academic Concern" ? "AC" : "OPEN",
    infractionLevel: "1",
  }));

  render(<TotalReferralByWeek punishmentResponse={referrals} officeReferrals={[]} />);
  expect(screen.getByText("Academic Concern: 1")).toBeInTheDocument();
  expect(screen.getByText("Teacher Managed: 1")).toBeInTheDocument();
});
