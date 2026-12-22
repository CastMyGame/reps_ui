/** A saved disciplinary case is not proof that assignment attachment succeeded. */
export function assignmentCreationWarning(data: unknown): string {
  const responses = Array.isArray(data) ? data : [data];
  if (responses.some(response => response?.punishment?.reflectionStatus === "UNAVAILABLE"))
    return "Office referral saved. No approved Level 4 reflection was available. Contact school staff.";
  const count = responses.filter(response => response?.punishment?.assignmentWork?.state === "UNAVAILABLE").length;
  return count ? `${count} saved case${count === 1 ? " has" : "s have"} an unavailable assignment. Open Assignment work to review and attach the intended template.` : "";
}
