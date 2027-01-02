import { render, screen } from "@testing-library/react";
import StudentReferralsPieChart from "./studentReferralsPieChart";

jest.mock("echarts-for-react", () => ({
  __esModule: true,
  default: ({ option }: { option: { series: { data: { name: string; value: number }[] }[] } }) => (
    <ul>
      {option.series[0].data.map(({ name, value }) => (
        <li key={name}>{name}{": "}{value}</li>
      ))}
    </ul>
  ),
}));

test("counts a Shout Out and each concern separately from disciplinary referrals", () => {
  const names = ["Positive Behavior Shout Out!", "Behavioral Concern", "Academic Concern", "Dress Code"];
  const records = names.map(infractionName => ({ infractionName }));

  render(<StudentReferralsPieChart data={records} />);
  expect(screen.getByText("Positive Shout Out!: 1")).toBeInTheDocument();
  expect(screen.getByText("Behavioral Concern: 1")).toBeInTheDocument();
  expect(screen.getByText("Academic Concern: 1")).toBeInTheDocument();
  expect(screen.getByText("Teacher Referrals: 1")).toBeInTheDocument();
});

test("empty history has no chart slices", () => {
  render(<StudentReferralsPieChart data={[]} />);
  expect(screen.getByRole("status")).toHaveTextContent("No referrals to display yet");
  expect(screen.queryByRole("list")).not.toBeInTheDocument();
});
