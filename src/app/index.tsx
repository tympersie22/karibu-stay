import { Redirect } from "expo-router";
import { useHotel } from "@/lib/store";
export default function Index() {
  return (
    <Redirect
      href={useHotel((s) => s.onboarded) ? "/(tabs)/today" : "/welcome"}
    />
  );
}
