import ReactEcharts from "echarts-for-react";
import type { TeacherReferral } from "src/types/responses";
import { referralHistoryCategory } from "../../../utils/referralHistory";

interface StudentPieProps {
  data: Pick<TeacherReferral, "infractionName">[];
}

const StudentReferralsPieChart: React.FC<StudentPieProps> = ({
  data = [],
}) => {
  if (!data.length) return <p role="status">No referrals to display yet.</p>;
  const counts = { punishments: 0, positiveShoutOuts: 0, behavioralConcerns: 0, academicConcerns: 0 };
  for (const referral of data) {
    counts[referralHistoryCategory(referral.infractionName)] += 1;
  }

  const option = {
    tooltip: {
      trigger: "item",
    },
    legend: { bottom: 4, left: 8, right: 8, itemWidth: 14, itemGap: 7 },
    series: [
      {
        type: "pie",
        bottom: 70,
        stillShowZeroSum: false,
        label: { show: false },
        radius: "65%",
        data: [
          { value: counts.behavioralConcerns, name: "Behavioral Concern" },
          { value: counts.academicConcerns, name: "Academic Concern" },
          { value: counts.positiveShoutOuts, name: "Positive Shout Out!" },
          { value: counts.punishments, name: "Teacher Referrals" },
        ],
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: "rgba(0, 0, 0, 0.5)",
          },
        },
      },
    ],
  };

  return (
    <div>
      <ReactEcharts option={option} />
    </div>
  );
};

export default StudentReferralsPieChart;
