import { assignmentCreationWarning } from "./assignmentStatus";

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
