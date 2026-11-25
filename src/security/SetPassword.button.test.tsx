import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import axios from "axios";
import SetPassword from "./SetPassword";

jest.mock("axios");
jest.mock("../utils/jsonData", () => ({ baseUrl: "http://127.0.0.1:1" }));
const post=axios.post as jest.Mock;
beforeEach(() => { jest.resetAllMocks(); window.history.replaceState(null,"","/set-password#synthetic-button-link"); });
function show(){return render(<MemoryRouter><SetPassword /></MemoryRouter>);}
function fill(){fireEvent.change(screen.getByLabelText(/^New password/),{target:{value:"synthetic-passphrase"}});fireEvent.change(screen.getByLabelText(/^Confirm new password/),{target:{value:"synthetic-passphrase"}});}
function readable(button: HTMLElement) {
  const style=getComputedStyle(button);
  expect(style.color).toBe("rgb(255, 255, 255)");
  // JSDOM can resolve the hover rule without real pointer layout. Require the
  // actual readability invariant here; Chrome measures each interaction state.
  expect(style.backgroundColor.startsWith("rgb(")).toBe(true);
  const rgb=(style.backgroundColor.match(/\d+/g)||[]).map(Number);
  const linear=rgb.map(value=>{const c=value/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4});
  const luminance=linear.reduce((sum,value,i)=>sum+value*[0.2126,0.7152,0.0722][i],0);
  expect(1.05/(luminance+0.05)).toBeGreaterThanOrEqual(4.5);
}

test("enabled setup action has an opaque readable surface and accessible name",()=>{
  show();const button=screen.getByRole("button",{name:"Save password",exact:true});
  expect(button).toBeEnabled();expect(button).toHaveAccessibleName("Save password");
  readable(button);
  expect(button).toHaveClass("password-setup-submit");
});

test("pending action is distinct, disabled and locked without changing submission contract",async()=>{
  let finish!: (value:any)=>void;post.mockReturnValue(new Promise(resolve=>finish=resolve));
  show();fill();const form=screen.getByRole("form",{name:"Password setup"});
  fireEvent.submit(form);fireEvent.submit(form);
  const button=screen.getByRole("button",{name:"Saving password…",exact:true});
  expect(button).toBeDisabled();expect(button).toHaveStyle({"background-color":"#dce3e6",color:"#52636d"});
  expect(post).toHaveBeenCalledTimes(1);expect(post.mock.calls[0][0]).toBe("http://127.0.0.1:1/account-access/complete");
  expect(post.mock.calls[0][1].credential==="synthetic-button-link").toBe(true);
  await act(async()=>finish({status:204}));expect(await screen.findByText(/Password saved/)).toBeInTheDocument();
});

test("keyboard users can reach the enabled action and receive a visible focus outline",async()=>{
  show();screen.getByLabelText(/^Confirm new password/).focus();await userEvent.tab();
  const button=screen.getByRole("button",{name:"Save password",exact:true});
  expect(button).toHaveFocus();expect(button).toHaveClass("Mui-focusVisible");
  expect(button).toHaveStyle({outline:"3px solid #1976d2",outlineOffset:"3px"});
  expect(button.querySelector(".MuiTouchRipple-root")).toBeNull();
});

test("failure leaves an enabled retry action with readable colors and preserved inputs",async()=>{
  post.mockRejectedValue({response:{status:400}});show();fill();
  fireEvent.click(screen.getByRole("button",{name:"Save password",exact:true}));
  await screen.findByRole("alert");const button=screen.getByRole("button",{name:"Save password",exact:true});
  expect(button).toBeEnabled();readable(button);
  expect(screen.getByLabelText(/^New password/)).toHaveValue("synthetic-passphrase");
});
