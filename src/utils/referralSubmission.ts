import axios from "axios";
import { assignmentCreationWarning } from "./assignmentStatus";

export function referralCreationFailure(error: unknown): string {
  if (axios.isAxiosError(error) && [400, 422].includes(error.response?.status ?? 0)
      && typeof error.response?.data === "string"
      && (error.response.data.startsWith("The selected infraction has no usable catalog definition")
          || error.response.data === "Select an infraction before submitting.")) {
    return error.response.data;
  }
  return "The request did not complete. Check records before retrying.";
}

export function referralCreationWarning(data: unknown): string {
  const responses = Array.isArray(data) ? data : [data];
  const unconfirmed = responses.some(
    response => response?.notificationStatus === "DELIVERY_UNCONFIRMED",
  );
  const saved = responses.length === 1 ? "Referral saved." : "Referrals saved.";
  const notificationWarning = unconfirmed
    ? `${saved} Notification delivery could not be confirmed.`
    : "";
  return [notificationWarning, assignmentCreationWarning(data)].filter(Boolean).join(" ");
}
