import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import SetPassword from "./SetPassword";
import ResetPassword from "./Reset";
import ForgotPassword from "./forgotPassword";
import SinglePageSignIn from "./single-page-login";
import LandingPage from "../components/globalComponents/updatedLanding/landing";
import MobileLogin from "../components/mobile/MobileLandingLogin";
import { passwordValidation, recoveryAcknowledgment } from "./accountAccessFeedback";

jest.mock("axios");
jest.mock("../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const post = axios.post as jest.Mock;
beforeEach(() => {
  jest.resetAllMocks(); sessionStorage.clear();
  window.history.replaceState(null, "", "/set-password");
  Object.defineProperty(window, "matchMedia", { writable: true, value: jest.fn().mockReturnValue({ matches: false }) });
});

function deferred() {
  let resolve!: (value: any) => void, reject!: (reason: any) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function setup(password = "private-passphrase") {
  fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: password } });
  fireEvent.change(screen.getByLabelText(/^Confirm new password/), { target: { value: password } });
}
function setupLink() {
  window.history.replaceState(null, "", "/set-password#synthetic-setup-link");
  render(<MemoryRouter><SetPassword /></MemoryRouter>); setup();
}

test.each([
  ["a".repeat(11), false], ["a".repeat(12), true], ["a".repeat(72), true], ["a".repeat(73), false],
  ["é".repeat(36), true], ["é".repeat(37), false], ["😀".repeat(6), true],
  ["😀".repeat(18), true], ["😀".repeat(19), false], ["漢".repeat(24), true], ["漢".repeat(25), false],
  ["  private passphrase  ", true],
])("password boundary follows existing backend rules (%#)", (password, accepted) => {
  expect(passwordValidation(password, password) === "").toBe(accepted);
});

test("setup validates UTF-8 bytes and confirmation without consuming the link", async () => {
  setupLink(); setup("é".repeat(37));
  fireEvent.submit(screen.getByRole("form", { name: "Password setup" }));
  expect(screen.getByRole("alert")).toHaveTextContent(/72 UTF-8 bytes/);
  expect(post).not.toHaveBeenCalled();
  setup(); fireEvent.change(screen.getByLabelText(/^Confirm/), { target: { value: "different-value" } });
  fireEvent.submit(screen.getByRole("form"));
  expect(screen.getByRole("alert")).toHaveTextContent(/do not match/);
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByLabelText(/^New password/)).toHaveAttribute("aria-describedby", "password-guidance");
});

test.each(["invalid", "expired", "consumed", "disabled", "attempts exhausted"])("generic backend rejection gives safe recovery for %s without inventing a reason", async () => {
  post.mockRejectedValue({ response: { status: 400, data: { message: "private-provider-detail" } } });
  setupLink(); fireEvent.click(screen.getByRole("button", { name: "Save password" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(/invalid, expired, used, disabled or out of attempts/);
  expect(screen.getByRole("alert")).not.toHaveTextContent("private-provider-detail");
  expect(screen.getByRole("link", { name: "Request new setup instructions" })).toHaveAttribute("href", "/forgot-password");
  expect(screen.getByLabelText(/^New password/)).toHaveValue("private-passphrase");
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
});

test("setup pending lock, uncertain response and retry preserve form and credential", async () => {
  const request = deferred(); post.mockReturnValueOnce(request.promise);
  setupLink(); const form = screen.getByRole("form");
  fireEvent.submit(form); fireEvent.submit(form);
  expect(post).toHaveBeenCalledTimes(1);
  expect(form).toHaveAttribute("aria-busy", "true");
  expect(screen.getByRole("button", { name: /Saving password/ })).toBeDisabled();
  await act(async () => request.reject(new Error("private-network-details")));
  expect(screen.getByRole("alert")).toHaveTextContent(/password may have been saved/);
  expect(screen.getByRole("alert")).not.toHaveTextContent("private-network-details");
  post.mockResolvedValue({ status: 204 }); fireEvent.submit(form);
  expect(await screen.findByText(/Password saved/)).toBeInTheDocument();
  expect(post).toHaveBeenCalledTimes(2);
  expect(post.mock.calls[1][1].credential).toBe("synthetic-setup-link");
  expect(sessionStorage.length).toBe(0);
  expect(screen.queryByLabelText(/^New password/)).not.toBeInTheDocument();
});

test("school credential requires nonblank identity even on programmatic submit", () => {
  render(<MemoryRouter><SetPassword /></MemoryRouter>); setup();
  fireEvent.change(screen.getByLabelText(/^REPS username/), { target: { value: "   " } });
  fireEvent.change(screen.getByLabelText(/^School setup credential/), { target: { value: "   " } });
  fireEvent.submit(screen.getByRole("form"));
  expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent(/complete link/);
  expect(screen.getByLabelText(/^School setup credential/)).toHaveAttribute("type", "password");
});

test("unexpected setup success status never reports saved password", async () => {
  post.mockResolvedValue({ status: 200 }); setupLink();
  fireEvent.submit(screen.getByRole("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/could not be confirmed/);
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
});

test("legacy reset keeps its existing token/newPassword contract and shares validation", async () => {
  post.mockResolvedValue({ status: 200 });
  render(<MemoryRouter initialEntries={["/reset-password/synthetic-legacy-token"]}><Routes><Route path="/reset-password/:token" element={<ResetPassword />} /></Routes></MemoryRouter>);
  setup("漢".repeat(25)); fireEvent.submit(screen.getByRole("form")); expect(post).not.toHaveBeenCalled();
  setup(); fireEvent.submit(screen.getByRole("form"));
  expect(await screen.findByText(/Password saved/)).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith("http://127.0.0.1:1/reset-password", { token: "synthetic-legacy-token", newPassword: "private-passphrase" });
});

test("recovery pending lock, failure feedback, email preservation and privacy-safe retry", async () => {
  const request = deferred(); post.mockReturnValueOnce(request.promise);
  render(<ForgotPassword />);
  const email = screen.getByLabelText(/Enter email/);
  fireEvent.change(email, { target: { value: "teacher@example.test" } });
  const form=screen.getByRole("form"); fireEvent.submit(form); fireEvent.submit(form);
  expect(post).toHaveBeenCalledTimes(1); expect(email).toBeDisabled();
  await act(async () => request.reject({ response: { status: 503, data: "mail-provider-detail" } }));
  expect(screen.getByRole("alert")).toHaveTextContent(/Check your connection and mailbox/);
  expect(screen.getByRole("alert")).not.toHaveTextContent("mail-provider-detail");
  expect(email).toHaveValue("teacher@example.test"); expect(email).not.toBeDisabled();
  post.mockResolvedValue({ status: 202 }); fireEvent.submit(form);
  expect(await screen.findByText(recoveryAcknowledgment)).toBeInTheDocument();
  fireEvent.submit(form); expect(post).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
});

test.each(["eligible@example.test", "unknown@example.test"])("same recovery acknowledgment for synthetic request %#", async email => {
  post.mockResolvedValue({ status: 202 }); render(<ForgotPassword />);
  fireEvent.change(screen.getByLabelText(/Enter email/), { target: { value: email } });
  fireEvent.submit(screen.getByRole("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent(recoveryAcknowledgment);
  expect(screen.getByRole("alert")).not.toHaveTextContent(email);
});

test.each([400, 429, 500])("recovery %s never echoes provider details or claims delivery", async status => {
  post.mockRejectedValue({ response: { status, data: "account-exists-provider-detail" } });
  render(<ForgotPassword />); fireEvent.change(screen.getByLabelText(/Enter email/), { target: { value: "teacher@example.test" } });
  fireEvent.submit(screen.getByRole("form"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/does not confirm whether an account exists/);
  expect(screen.getByRole("alert")).not.toHaveTextContent("account-exists-provider-detail");
});

type LoginKind = "desktop" | "mobile" | "legacy";
function showLogin(kind: LoginKind) {
  (window.matchMedia as jest.Mock).mockReturnValue({ matches: kind === "mobile" });
  render(<MemoryRouter>{kind === "desktop" ? <LandingPage /> : kind === "mobile" ? <MobileLogin /> : <SinglePageSignIn />}</MemoryRouter>);
  if (kind === "desktop") fireEvent.click(screen.getByRole("button", { name: "Login", exact: true }));
  const form = screen.getByRole("form", { name: "Sign in with password" });
  const username=screen.getByLabelText(kind === "desktop" ? /User Name/ : kind === "mobile" ? "Username or email" : /Email Address/);
  const password=screen.getByLabelText(/^Password/);
  fireEvent.change(username,{target:{value:"teacher@example.test"}});
  fireEvent.change(password,{target:{value:"private-passphrase"}});
  return {form,username,password};
}

test.each<LoginKind>(["desktop","mobile","legacy"])("%s login locks pending submissions, preserves inputs and retries", async kind => {
  const request=deferred(); post.mockReturnValueOnce(request.promise);
  const {form,username,password}=showLogin(kind);
  fireEvent.submit(form); fireEvent.submit(form);
  expect(post).toHaveBeenCalledTimes(1); expect(form).toHaveAttribute("aria-busy","true");
  expect(password).toBeDisabled();
  await act(async()=>request.reject(new Error("private-network-detail")));
  expect(screen.getByRole("alert")).toHaveTextContent(/Check your connection and try again/);
  expect(username).toHaveValue("teacher@example.test"); expect(password).toHaveValue("private-passphrase");
  expect(sessionStorage.getItem("Authorization")).toBeNull();
  post.mockResolvedValue({data:{response:"synthetic-session",userModel:{username:"teacher@example.test",school:"Synthetic",roles:[{role:"TEACHER"}]}}});
  fireEvent.submit(form);
  await waitFor(()=>expect(sessionStorage.getItem("Authorization")).toBe("synthetic-session"));
  expect(post).toHaveBeenCalledTimes(2);
});

test.each<LoginKind>(["desktop","mobile","legacy"])("%s 200 authentication rejection and malformed session never report success", async kind => {
  post.mockResolvedValueOnce({data:{response:"private-error-body",userModel:null}})
    .mockResolvedValueOnce({data:{response:"",userModel:{username:"teacher@example.test",roles:[{role:"TEACHER"}]}}});
  const {form}=showLogin(kind); fireEvent.submit(form);
  expect(await screen.findByRole("alert")).toHaveTextContent(/latest setup invitation/);
  expect(screen.getByRole("alert")).not.toHaveTextContent("private-error-body");
  fireEvent.submit(form); await waitFor(()=>expect(post).toHaveBeenCalledTimes(2));
  expect(sessionStorage.getItem("Authorization")).toBeNull();
});

test("setup controls support label association, keyboard focus and mobile-sized content without a fixed modal", () => {
  render(<MemoryRouter><SetPassword /></MemoryRouter>);
  const username=screen.getByLabelText(/^REPS username/);
  userEvent.tab(); expect(username).toHaveFocus();
  userEvent.tab(); expect(screen.getByLabelText(/^School setup credential/)).toHaveFocus();
  expect(username).toHaveAccessibleName(/REPS username/);
  expect(screen.getByLabelText(/^New password/)).toHaveAccessibleDescription(/72 UTF-8 bytes/);
  expect(document.querySelector('.pop-modal')).toBeNull();
  expect(screen.getByRole("link",{name:"Back to sign in"})).toBeInTheDocument();
});
