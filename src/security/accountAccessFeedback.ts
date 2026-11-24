import { loginRole } from "../utils/accountAdministration";

export const passwordGuidance =
  "Use at least 12 UTF-16 units and no more than 72 UTF-8 bytes. Most characters count as one unit; emoji can count as two. Accented letters and emoji can use multiple bytes. Spaces are preserved. No uppercase, number or symbol rule is required.";

export function passwordValidation(password: string, confirmation: string): string {
  // Match Java String.length() and the backend's UTF-8 BCrypt limit.
  if (password.length < 12) return "Your password needs at least 12 UTF-16 units. Try a longer private passphrase.";
  if (new Blob([password]).size > 72) return "Your password exceeds 72 UTF-8 bytes. Shorten it; accented letters and emoji can use multiple bytes.";
  if (password !== confirmation) return "The passwords do not match. Enter the same password in both fields.";
  return "";
}

export const setupRecovery =
  "Setup could not be confirmed. The credential may be invalid, expired, used, disabled or out of attempts. If you already saved a password, try it at sign-in first. Otherwise, request a new setup email from this REPS environment or ask your school administrator to reissue your invitation. Students can ask their teacher for a new school setup credential.";

export function setupFailure(error: any): string {
  if (error?.response?.status === 429) return "Too many attempts. Wait before retrying. " + setupRecovery;
  if (!error?.response || error.response.status >= 500)
    return "The result could not be confirmed because of a connection or service problem. Your password may have been saved. Try your new password at sign-in before requesting another link. Your entries are preserved here.";
  return setupRecovery;
}

export const recoveryAcknowledgment =
  "If account access is available, setup instructions have been requested. Check your private mailbox and spam folder for the latest link. Delivery is not confirmed. Students without private mailbox access should ask their teacher.";

export function recoveryFailure(error: any): string {
  if (error?.response?.status === 429) return "Too many requests. Wait before retrying. This does not confirm whether an account exists.";
  return "We could not confirm the setup request. Check your connection and mailbox before retrying. If school access needs review, pending or inactive accounts require school administrator activation first. This does not confirm whether an account exists.";
}

export function loginFailure(error?: any): string {
  if (error?.response?.status === 429) return "Too many sign-in attempts. Wait before trying again.";
  if (error && (!error.response || error.response.status >= 500))
    return "Sign-in could not be confirmed. Check your connection and try again. Your entries are preserved.";
  return "Sign-in was not confirmed. Check your username and password. For first login, use your latest setup invitation to choose a password. You can request setup instructions below; school access or activation questions need your administrator.";
}

export function confirmedLogin(data: any) {
  const user = data?.userModel;
  const token = data?.response;
  const role = user ? loginRole(user) : "";
  return user && typeof user.username === "string" && user.username.trim() &&
    typeof token === "string" && token.trim() && role
    ? { user, token, role } : null;
}
