import React, { useState } from "react";
import {
  Table,
  TableContainer,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@mui/material";

import { dateCreateFormat } from "../../../helperComponents/helperComponents";
import SubmissionNotice from "../SubmissionNotice";
import OfficeReviewDialog from "./OfficeReviewDialog";
import { Button } from "@mui/material";
import { OfficeReferral } from "src/types/responses";

interface OfficeReferralProps {
  data: OfficeReferral[];
}

const OfficeReferrals: React.FC<OfficeReferralProps> = ({ data }) => {
  const [selected, setSelected] = useState<string>();
  const [closedIds, setClosedIds] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [barOpen, setBarOpen] = useState(true);
  const [showClosed, setShowClosed] = useState(false);
  const visible = data.filter(item => (item.status === "CLOSED" || closedIds.includes(item.officeReferralId)) === showClosed);
  const hasScroll = visible.length > 2;

  return !barOpen ? (
    <div className="shout-out-bar-container">
      <div className="bar-content">
        <span
          style={{
            fontSize: "32px",
            fontWeight: "bold",
            cursor: "pointer",
            userSelect: "none",
            marginTop: "3px",
            display: "inline-block",
            transform: barOpen ? "translateY(-3px) scale(1.1)" : "scale(1)",
            transition: "transform 0.3s ease",
          }}
          onClick={() => setBarOpen(!barOpen)}
        >
          {barOpen ? "-" : "+"}
        </span>
        <h5
          style={{
            marginLeft: "20px",
            fontSize: 24,
            fontWeight: "bold",
          }}
        >
          Office Managed Referrals
        </h5>
      </div>
    </div>
  ) : (
    <>
      <SubmissionNotice message={notice} dismiss={() => setNotice("")} />
      <div className="bar-container open">
        <div className="bar-content">
          <span
            style={{
              fontSize: "32px",
              fontWeight: "bold",
              cursor: "pointer",
              userSelect: "none",
              marginTop: "3px",
              display: "inline-block",
              transform: barOpen ? "translateY(-3px) scale(1.1)" : "scale(1)",
              transition: "transform 0.3s ease",
            }}
            onClick={() => setBarOpen(!barOpen)}
          >
            {barOpen ? "-" : "+"}
          </span>
          <h5 style={{ marginLeft: "20px", fontSize: 24, fontWeight: "bold" }}>
            Office Managed Referrals
          </h5>{" "}
        </div>
      </div>
      <Button onClick={() => setShowClosed(!showClosed)}>{showClosed ? "Show open referrals" : "Show closed referrals"}</Button>
      <TableContainer
        style={{
          width: "100%",
          height: hasScroll ? "200px" : "auto",
          overflowY: hasScroll ? "scroll" : "visible",
        }}
      >
        <Table className="shoutouts-table">
          <TableHead>
            <TableRow>
              <TableCell
                className="table-header-cell"
                style={{
                  width: "20%",
                }}
              >
                Created On
              </TableCell>
              <TableCell
                className="table-header-cell"
                style={{
                  width: "20%",
                }}
              >
                Student
              </TableCell>
              <TableCell
                className="table-header-cell"
                style={{
                  width: "20%",
                }}
              >
                Description
              </TableCell>
              <TableCell
                className="table-header-cell"
                style={{
                  width: "20%",
                }}
              >
                Created By
              </TableCell>
              <TableCell
                className="table-header-cell"
                style={{
                  width: "20%",
                }}
              >
                Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visible.length ? (visible.map(x => (
                  <TableRow key={x.officeReferralId}>
                    <TableCell
                      style={{
                        width: "20%",
                        fontSize: 18,
                        color: "black",
                        whiteSpace: "normal",
                        wordWrap: "break-word",
                        textAlign: "center",
                        verticalAlign: "middle",
                      }}
                    >
                      {dateCreateFormat(x.timeCreated)}
                    </TableCell>
                    <TableCell
                      style={{
                        width: "20%",
                        fontSize: 18,
                        color: "black",
                        whiteSpace: "normal",
                        wordWrap: "break-word",
                        textAlign: "center",
                        verticalAlign: "middle",
                      }}
                    >
                      {x.studentEmail}{" "}
                    </TableCell>
                    <TableCell
                      style={{
                        width: "30%",
                        fontSize: 18,
                        color: "black",
                        whiteSpace: "normal",
                        wordWrap: "break-word",
                        textAlign: "center",
                        verticalAlign: "middle",
                      }}
                    >
                      {(Array.isArray(x.referralDescription) ? x.referralDescription[0] : x.referralDescription) || "Unavailable"}
                    </TableCell>
                    <TableCell
                      style={{
                        width: "30%",
                        fontSize: 18,
                        color: "black",
                        whiteSpace: "normal",
                        wordWrap: "break-word",
                        textAlign: "center",
                        verticalAlign: "middle",
                      }}
                    >
                      {x.teacherEmail}
                    </TableCell>
                    <TableCell
                      style={{
                        width: "30%",
                        fontSize: 18,
                        color: "black",
                        whiteSpace: "normal",
                        wordWrap: "break-word",
                        textAlign: "center",
                        verticalAlign: "middle",
                      }}
                    >
                      <Button variant="contained" onClick={() => {
                        setNotice("");
                        setSelected(x.officeReferralId);
                      }}>{showClosed ? "View resolution" : "Review Referral"}</Button>
                    </TableCell>
                  </TableRow>
                ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={5}
                  style={{
                    fontSize: 18,
                    fontWeight: "lighter",
                    fontStyle: "italic",
                  }}
                >
                  No {showClosed ? "closed" : "open"} office referrals.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>{" "}
      {selected && <OfficeReviewDialog key={selected} id={selected} dismiss={() => setSelected(undefined)}
        onClosed={() => {
          setClosedIds(previous => [...previous, selected]);
          setSelected(undefined);
          setNotice("Office referral closed and remediation saved. Reflection status is unchanged.");
          window.dispatchEvent(new Event("reps:office-closed"));
        }} />}
    </>
  );
};

export default OfficeReferrals;
