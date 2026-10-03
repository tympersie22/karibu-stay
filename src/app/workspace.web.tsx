import { Redirect } from "expo-router";
import { appMode } from "@/lib/runtime";
// The persistent production layout owns the staff UI; routes carry view history.
export default function Workspace() {
  return appMode === "production" ? null : <Redirect href="/" />;
}
