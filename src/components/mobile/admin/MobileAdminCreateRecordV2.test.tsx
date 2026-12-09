import { act, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import { MemoryRouter } from "react-router-dom";
import { get } from "../../../utils/api/api";
import MobileAdminCreateRecordV2 from "./MobileAdminCreateRecordV2";

jest.mock("axios");
jest.mock("../../../utils/api/api", () => ({ get: jest.fn(), handleLogout: jest.fn() }));
jest.mock("../../../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));

test("a referral with an unconfirmed notification stays saved and an in-flight duplicate is ignored", async () => {
  (get as jest.Mock).mockResolvedValue({ teacher: { email: "admin@example.test" } });
  (axios.get as jest.Mock).mockResolvedValue({
    data: [{ studentEmail: "student@example.test", firstName: "Synthetic", lastName: "Student", grade: "7" }],
  });
  let complete!: (value: unknown) => void;
  (axios.post as jest.Mock).mockImplementation(() => new Promise(resolve => { complete = resolve; }));

  render(<MemoryRouter><MobileAdminCreateRecordV2 /></MemoryRouter>);
  fireEvent.click(await screen.findByRole("radio", { name: /Referral/ }));
  fireEvent.click(screen.getByRole("checkbox", { name: /Synthetic Student/ }));
  fireEvent.change(screen.getByLabelText("Referral type"), { target: { value: "Academic Concern" } });
  const period = screen.getByLabelText("Period") as HTMLSelectElement;
  fireEvent.change(period, { target: { value: period.options[1].value } });
  fireEvent.change(screen.getByLabelText("Brief description"), { target: { value: "Synthetic referral" } });
  const form = screen.getByRole("button", { name: "Create referral for 1" }).closest("form")!;
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(axios.post).toHaveBeenCalledTimes(1);
  expect(axios.post).toHaveBeenCalledWith(
    expect.stringContaining("/startPunish/formList"),
    [expect.objectContaining({ infractionName: "Academic Concern" })],
    expect.anything(),
  );

  await act(async () => {
    complete({ data: [{ punishment: { punishmentId: "saved-case", status: "AC" }, notificationStatus: "DELIVERY_UNCONFIRMED" }] });
  });

  expect(screen.getByText("Referral created")).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Referral saved. Notification delivery could not be confirmed.");
  expect(screen.queryByText(/check records before retrying/i)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create another record" }));
  expect(screen.getByLabelText("Brief description")).toHaveValue("");
});
