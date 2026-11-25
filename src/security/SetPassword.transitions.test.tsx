import { StrictMode } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BrowserRouter, useNavigate } from "react-router-dom";
import axios from "axios";
import SetPassword from "./SetPassword";

jest.mock("axios");
jest.mock("../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const post = axios.post as jest.Mock;
const first = "synthetic-first-link", second = "synthetic-second-link";
beforeEach(() => {
  jest.resetAllMocks(); sessionStorage.clear(); localStorage.clear();
  window.history.replaceState(null, "", "/set-password");
});
afterEach(() => jest.restoreAllMocks());
function show(fragment = first) {
  window.history.replaceState({ marker: "safe-state" }, "", "/set-password?source=fixture#" + fragment);
  return render(<StrictMode><BrowserRouter><SetPassword /></BrowserRouter></StrictMode>);
}
function passwords() {
  fireEvent.change(screen.getByLabelText(/^New password/), { target: { value: "synthetic-passphrase" } });
  fireEvent.change(screen.getByLabelText(/^Confirm new password/), { target: { value: "synthetic-passphrase" } });
}
function submit() { fireEvent.submit(screen.getByRole("form", { name: "Password setup" })); }
function transition(fragment: string) {
  const oldURL = window.location.href;
  const newURL = new URL(window.location.pathname + window.location.search + (fragment ? "#" + fragment : ""), oldURL).href;
  act(() => {
    window.history.pushState(window.history.state, "", newURL);
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL }));
  });
}
function deferred() {
  let resolve!: (v: any) => void, reject!: (v: any) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("initial link remains usable under StrictMode; fragment removed without losing query/history state", async () => {
  post.mockResolvedValue({ status: 204 }); show();
  expect(window.location.hash === "").toBe(true);
  expect(window.location.search).toBe("?source=fixture");
  expect(window.history.state.marker).toBe("safe-state");
  passwords(); submit();
  await screen.findByText(/Password saved/);
  expect(post.mock.calls[0][1].credential === first).toBe(true);
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

test("new same-tab fragment replaces authority and clears stale password, confirmation and validation", async () => {
  post.mockResolvedValue({ status: 204 }); show();
  passwords(); fireEvent.change(screen.getByLabelText(/^Confirm/), { target: { value: "does-not-match" } }); submit();
  expect(screen.getByRole("alert")).toHaveTextContent(/do not match/);
  transition(second);
  expect(window.location.hash === "").toBe(true);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  expect(screen.getByLabelText(/^Confirm/)).toHaveValue("");
  passwords(); submit(); await screen.findByText(/Password saved/);
  expect(post).toHaveBeenCalledTimes(1);
  expect(post.mock.calls[0][1].credential === second).toBe(true);
});

test("new invitation replaces a consumed-link error and clears an earlier success", async () => {
  post.mockRejectedValueOnce({ response: { status: 400 } }).mockResolvedValue({ status: 204 });
  show(); passwords(); submit(); await screen.findByRole("alert");
  transition(second); expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  passwords(); submit(); await screen.findByText(/Password saved/);
  transition(first);
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  passwords(); submit(); await screen.findByText(/Password saved/);
  expect(post.mock.calls.map(c => c[1].credential === second)).toEqual([false, true, false]);
});

test.each(["success", "failure"])("old in-flight %s cannot complete, error or unlock the new pending context", async outcome => {
  const old = deferred(), current = deferred();
  post.mockReturnValueOnce(old.promise).mockReturnValueOnce(current.promise);
  show(); passwords(); submit();
  expect(screen.getByRole("button", { name: /Saving password/ })).toBeDisabled();
  transition(second);
  expect(screen.getByRole("button", { name: "Save password" })).toBeEnabled();
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  passwords(); submit(); submit(); expect(post).toHaveBeenCalledTimes(2);
  await act(async () => outcome === "success" ? old.resolve({ status: 204 }) : old.reject({ response: { status: 400 } }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Saving password/ })).toBeDisabled();
  submit(); expect(post).toHaveBeenCalledTimes(2);
  await act(async () => current.resolve({ status: 204 }));
  await screen.findByText(/Password saved/);
  expect(post.mock.calls[1][1].credential === second).toBe(true);
});

test.each(["%zz", "bad fragment", "a/b", "a".repeat(129), "#"])("malformed replacement %# never falls back to previous authority or echoes the fragment", malformed => {
  show(); passwords(); transition(malformed);
  expect(window.location.hash === "").toBe(true);
  expect(screen.queryByLabelText(/^School setup credential/)).not.toBeInTheDocument();
  passwords(); submit(); expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent(/no usable credential/);
  expect(screen.getByRole("alert").textContent?.includes(first)).toBe(false);
  expect(screen.getByRole("alert").textContent?.includes(malformed)).toBe(false);
});

test("fragment removal clears earlier authority and enters an empty explicit school-credential context", () => {
  show(); passwords(); transition("");
  expect(screen.getByLabelText(/^REPS username/)).toHaveValue("");
  expect(screen.getByLabelText(/^School setup credential/)).toHaveValue("");
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  passwords(); submit(); expect(post).not.toHaveBeenCalled();
});

test("invitation replacement clears a previously entered school username and credential", async () => {
  render(<BrowserRouter><SetPassword /></BrowserRouter>);
  fireEvent.change(screen.getByLabelText(/^REPS username/), { target: { value: "synthetic-school-user" } });
  fireEvent.change(screen.getByLabelText(/^School setup credential/), { target: { value: "ABCD-2345-EFGH" } });
  passwords(); transition(second);
  expect(screen.queryByLabelText(/^REPS username/)).not.toBeInTheDocument();
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  post.mockResolvedValue({ status: 204 }); passwords(); submit(); await screen.findByText(/Password saved/);
  expect(post.mock.calls[0][1].username === undefined && post.mock.calls[0][1].credential === second).toBe(true);
});

test("an empty fragment on fresh mount is scrubbed and cannot submit authority", () => {
  show(""); expect(window.location.href.includes("#")).toBe(false);
  passwords(); submit(); expect(post).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toHaveTextContent(/no usable credential/);
});

test("router pushState transitions are handled without a native hashchange event", async () => {
  function Links() {
    const navigate = useNavigate();
    return <><button onClick={() => navigate('/set-password#' + second)}>Next invitation</button><button onClick={() => navigate('/set-password')}>Manual setup</button></>;
  }
  window.history.replaceState(null, "", "/set-password#" + first);
  render(<BrowserRouter><Links /><SetPassword /></BrowserRouter>);
  passwords(); fireEvent.click(screen.getByRole("button", { name: "Next invitation" }));
  expect(window.location.hash === "").toBe(true);
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  post.mockRejectedValue({ response: { status: 400 } }); passwords(); submit();
  await screen.findByRole("alert"); expect(post.mock.calls[0][1].credential === second).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Manual setup" }));
  expect(screen.getByLabelText(/^School setup credential/)).toHaveValue("");
});

test("queued stale hashchange cannot clear a replacement already adopted by the router", async () => {
  show(); const newURL = window.location.origin + "/set-password#" + second;
  transition(second); passwords();
  act(() => window.dispatchEvent(new HashChangeEvent("hashchange", { newURL })));
  expect(screen.getByLabelText(/^New password/)).toHaveValue("synthetic-passphrase");
  post.mockResolvedValue({ status: 204 }); submit(); await screen.findByText(/Password saved/);
  expect(post.mock.calls[0][1].credential === second).toBe(true);
});

test("immediate submit before a fragment event cannot submit old credentials", async () => {
  show(); passwords();
  act(() => window.history.pushState(null, "", "/set-password#" + second));
  submit(); expect(post).not.toHaveBeenCalled();
  expect(window.location.hash === "").toBe(true);
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  post.mockResolvedValue({ status: 204 }); passwords(); submit(); await screen.findByText(/Password saved/);
  expect(post.mock.calls[0][1].credential === second).toBe(true);
});

test("refresh/remount after URL scrubbing cannot recover or reuse the previous credential", async () => {
  const old = deferred(); post.mockReturnValue(old.promise);
  const view=show(); passwords(); submit(); view.unmount();
  render(<BrowserRouter><SetPassword /></BrowserRouter>);
  expect(screen.getByLabelText(/^School setup credential/)).toHaveValue("");
  await act(async () => old.resolve({ status: 204 }));
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
  passwords(); submit(); expect(post).toHaveBeenCalledTimes(1);
  expect(sessionStorage.length + localStorage.length).toBe(0);
});

test("legacy token replacement preserves reset contract and ignores an earlier response", async () => {
  const old=deferred(); post.mockReturnValueOnce(old.promise).mockResolvedValue({ status: 200 });
  const view=render(<BrowserRouter><SetPassword legacyToken={first} /></BrowserRouter>);
  passwords(); submit();
  view.rerender(<BrowserRouter><SetPassword legacyToken={second} /></BrowserRouter>);
  expect(screen.getByLabelText(/^New password/)).toHaveValue("");
  await act(async () => old.resolve({ status: 200 }));
  expect(screen.queryByText(/Password saved/)).not.toBeInTheDocument();
  passwords(); submit(); await screen.findByText(/Password saved/);
  expect(post.mock.calls[1][0]).toBe("http://127.0.0.1:1/reset-password");
  expect(post.mock.calls[1][1].token === second).toBe(true);
});

test("credential replacements and consumed errors are absent from visible text, logs and storage", async () => {
  const spies=[jest.spyOn(console,"log").mockImplementation(()=>{}),jest.spyOn(console,"warn").mockImplementation(()=>{}),jest.spyOn(console,"error").mockImplementation(()=>{})];
  post.mockRejectedValue({ response: { status: 400, data: second } });
  show(); transition(second); passwords(); submit(); await screen.findByRole("alert");
  expect([first,second].some(v=>document.body.textContent?.includes(v))).toBe(false);
  expect(spies.some(spy=>spy.mock.calls.some(call=>[first,second].some(v=>call.map(String).join(' ').includes(v))))).toBe(false);
  expect(sessionStorage.length + localStorage.length).toBe(0);
});
