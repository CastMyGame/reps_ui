import React from "react";
import ReactEcharts from "echarts-for-react";
import "./CustomPieChart.css";
import { TeacherDto } from "src/types/responses";
import { countLast7Days } from "src/helperComponents/helperComponents";

interface AdminTeacherByTypeProps {
  writeUpResponse: TeacherDto[];
}

export const AdminTeacherReferralByTypePieChart: React.FC<
  AdminTeacherByTypeProps
> = ({ writeUpResponse }) => {
  const tardyData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Tardy"
  );
  const horseplayData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Horseplay"
  );
  const dressCodeData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Dress Code"
  );
  const unauthorizedDeviceData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Unauthorized Device/Cell Phone"
  );

  const disruptiveBehaviorData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Disruptive Behavior"
  );
  const inappropriateLanguage = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Inappropriate Language"
  );
  const behavioralConcernData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Behavioral Concern"
  );
  const academicConcernData = countLast7Days(
    writeUpResponse || [],
    (item) => item.infractionName === "Academic Concern"
  );

  const option = {
    responsive: true,
    maintainAspectRatio: false,
    tooltip: {
      trigger: "item",
    },
    legend: { bottom: 4, left: 8, right: 8, itemWidth: 14, itemGap: 7 },
    series: [
      {
        type: "pie",
        bottom: 115,
        stillShowZeroSum: false,
        label: {
          show: false,
        },
        radius: "78%",
        data: [
          {
            value: unauthorizedDeviceData,
            name: "Unauthorized Device/Cell Phone",
            itemStyle: {
              color: "#ff0000",
            },
          },
          {
            value: inappropriateLanguage,
            name: "Inappropriate Language",
            itemStyle: {
              color: "#a5142c",
            },
          },
          {
            value: disruptiveBehaviorData,
            name: "Disruptive Behavior",
            itemStyle: {
              color: "#ffA500",
            },
          },
          {
            value: dressCodeData,
            name: "Dress Code",
            itemStyle: {
              color: "#C7EA46",
            },
          },
          {
            value: tardyData,
            name: "Tardy",
            itemStyle: {
              color: "#800080",
            },
          },
          {
            value: horseplayData,
            name: "Horseplay",
            itemStyle: {
              color: "#964B00",
            },
          },
          {
            value: behavioralConcernData,
            name: "Behavioral Concern",
            itemStyle: {
              color: "#0000FF",
            },
          },
          {
            value: academicConcernData,
            name: "Academic Concern",
            itemStyle: {
              color: "#000000",
            },
          },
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

  if (!option.series[0].data.some(item => item.value > 0)) {
    return <p role="status">No teacher referrals this week.</p>;
  }
  return (
    <ReactEcharts style={{ height: "340px", width: "100%" }} option={option} />
  );
};
