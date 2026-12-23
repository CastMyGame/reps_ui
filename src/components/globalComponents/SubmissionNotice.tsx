import { Alert, Snackbar } from "@mui/material";

export default function SubmissionNotice({ message, dismiss }: { message: string; dismiss: () => void }) {
  return <Snackbar open={!!message} autoHideDuration={8000} anchorOrigin={{ vertical: "top", horizontal: "center" }}
    onClose={(_, reason) => { if (reason !== "clickaway") dismiss(); }}>
    <Alert role="status" severity="success" variant="filled" onClose={dismiss}
      sx={{ bgcolor: "#155739", color: "#fff", fontSize: "16px", lineHeight: 1.5, maxWidth: 540,
        "& .MuiAlert-message": { color: "inherit", fontSize: "16px" }, "& .MuiIconButton-root": { color: "inherit" } }}>
      {message}
    </Alert>
  </Snackbar>;
}
