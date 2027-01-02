import React, { useState, useEffect } from "react";
import { AgGridReact } from "ag-grid-react";
import "ag-grid-community/styles/ag-grid.css";
import "ag-grid-community/styles/ag-theme-quartz.css";
import { IncidentList, TeacherDto } from "src/types/responses";
import { Employee } from "src/types/school";
import { ColDef } from "ag-grid-community";
import {
  currentWeek,
  extractDataByWeek,
} from "src/helperComponents/helperComponents";

interface Top5Props {
  punishmentResponse: TeacherDto[];
  teachers: Employee[];
}

export const Top5TeacherRatioTable: React.FC<Top5Props> = ({
  punishmentResponse,
  teachers,
}) => {
  const [mostPositiveRowData, setMostPositiveRowData] = useState<
    IncidentList[]
  >([]);

  useEffect(() => {
    // Create a list of teachers with incidents
    const teachersWithIncidentsList = teachers
      .map((teacher: Employee) => {
        const teacherIncidents = punishmentResponse.filter(
          (item: TeacherDto) => item.teacherEmail === teacher.email
        );

        if (teacherIncidents.length > 0) {
          const incidentsForWeek = extractDataByWeek(
            currentWeek,
            teacherIncidents
          );
          const totalIncidents = incidentsForWeek.length;
          const posIncidents = incidentsForWeek.filter(
            (item) =>
              "infractionName" in item &&
              item.infractionName === "Positive Behavior Shout Out!"
          ).length;

          // Avoid division by zero and ensure posRatio is a number
          const posRatio =
            totalIncidents > 0
              ? Number(((posIncidents / totalIncidents) * 100).toFixed(2))
              : 0;

          return {
            teacherName: `${teacher.firstName} ${teacher.lastName}`,
            posRatio,
          };
        }
        return null;
      })
      .filter(Boolean); // Remove any null values

    // Sort by posRatio in descending order and slice the top two teachers for "Most Positive"
    const topTwoTeachers = (teachersWithIncidentsList as IncidentList[])
      .sort((a: IncidentList, b: IncidentList) => b.posRatio - a.posRatio)
      .slice(0, 2);

    // Set the rowData for both tables
    setMostPositiveRowData(topTwoTeachers);
  }, [punishmentResponse, teachers]);

  const colDefs = [
    { field: "teacherName", headerName: "Teacher Name" },
    { field: "posRatio", headerName: "Positive Ratio (%)" },
  ];

  return (
    <div
      style={{
        width: "100%",
      }}
    >
      <h3 style={{ textAlign: "center" }}>Most Positive</h3>
      <div className="ag-theme-quartz">
        <AgGridReact
          defaultColDef={{ flex: 1, wrapHeaderText: true, autoHeaderHeight: true, wrapText: true, autoHeight: true }}
          rowData={mostPositiveRowData}
          columnDefs={colDefs as ColDef[]}
          domLayout="autoHeight"
        />
      </div>
    </div>
  );
};
