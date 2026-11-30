import { act, render } from "@testing-library/react";
import { MemoryRouter, useNavigate } from "react-router-dom";
import IdleComponent from "./IdleTimerContainer";
import { checkSessionExpiration } from "../utils/api/session";

jest.mock("react-idle-timer", () => ({ useIdleTimer: jest.fn() }));
jest.mock("../utils/api/session", () => ({ checkSessionExpiration: jest.fn() }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  (checkSessionExpiration as jest.Mock).mockResolvedValue(undefined);
});
afterEach(() => jest.useRealTimers());

test("session polling retains its cadence across rerenders and stops on unmount", () => {
  const show = () => <MemoryRouter initialEntries={["/dashboard/teacher"]}><IdleComponent /></MemoryRouter>;
  const view = render(show());
  act(() => { jest.advanceTimersByTime(30000); });
  view.rerender(show());
  act(() => { jest.advanceTimersByTime(30000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(1);
  act(() => { jest.advanceTimersByTime(60000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
  act(() => { jest.advanceTimersByTime(60000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(2);
});

test("public/private transitions retain the existing polling exclusions and clean up timers", () => {
  let navigate!: ReturnType<typeof useNavigate>;
  const Navigation = () => { navigate = useNavigate(); return null; };
  const view = render(<MemoryRouter initialEntries={["/set-password"]}><Navigation /><IdleComponent /></MemoryRouter>);
  act(() => { jest.advanceTimersByTime(60000); });
  expect(checkSessionExpiration).not.toHaveBeenCalled();
  act(() => { navigate("/dashboard/teacher"); });
  act(() => { jest.advanceTimersByTime(60000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(1);
  act(() => { navigate("/forgot-password"); });
  act(() => { jest.advanceTimersByTime(60000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(1);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
});

test("a failed session check remains handled without interrupting later polling", async () => {
  (checkSessionExpiration as jest.Mock).mockRejectedValueOnce(new Error("synthetic offline"));
  const view = render(<MemoryRouter initialEntries={["/dashboard/teacher"]}><IdleComponent /></MemoryRouter>);
  await act(async () => { jest.advanceTimersByTime(120000); });
  expect(checkSessionExpiration).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(jest.getTimerCount()).toBe(0);
});
