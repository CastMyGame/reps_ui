import { useParams } from "react-router-dom";
import SetPassword from "./SetPassword";

// Preserve the legacy reset endpoint; current invitations use fragment-based setup.
export default function ResetPassword() {
  const { token } = useParams<{ token: string }>();
  return <SetPassword legacyToken={token ?? ""} />;
}
