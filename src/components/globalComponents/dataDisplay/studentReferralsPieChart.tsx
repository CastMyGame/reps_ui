import ReactEcharts from "echarts-for-react";
import type { TeacherReferral } from "src/types/responses";
import { referralHistoryCategory } from "../../../utils/referralHistory";

interface StudentPieProps {
  data: Pick<TeacherReferral, "infractionName">[];
}

const StudentReferralsPieChart: React.FC<StudentPieProps> = ({
  data = [],
}) => {
  const counts = { punishments: 0, positiveShoutOuts: 0, behavioralConcerns: 0, academicConcerns: 0 };
  for (const referral of data) {
    counts[referralHistoryCategory(referral.infractionName)] += 1;
  }

  const option = {
    title: {
      text: "Referral Breakdown",
      left: "center",
    },
    tooltip: {
      trigger: "item",
    },
    legend: {
      orient: "vertical",
      left: "left",
    },
    series: [
      {
        type: "pie",
        radius: "50%",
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
