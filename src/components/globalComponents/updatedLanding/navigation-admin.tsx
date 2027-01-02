import { DashboardNav, StaffActions } from "./DashboardNav";

export const NavigationAdmin = (props: StaffActions) =>
  <DashboardNav actions={props} staff={props} admin />;
