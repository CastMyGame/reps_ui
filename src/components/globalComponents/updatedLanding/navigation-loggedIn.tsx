import { DashboardNav, StaffActions } from "./DashboardNav";

export const NavigationLoggedIn = (props: StaffActions & {teacherPanel?: string; reviews?: number}) =>
  <DashboardNav actions={{...props, panel: props.teacherPanel}} staff={props} reviews={props.reviews} />;
