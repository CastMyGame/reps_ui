export function studentRows<T extends { studentEmail: string }>(rows: T[], email: string | null) {
  return (rows || []).filter(row => !!email && row.studentEmail?.toLowerCase() === email.toLowerCase());
}
