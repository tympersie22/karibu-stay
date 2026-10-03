import { Redirect, useLocalSearchParams } from "expo-router";
import { appMode } from "@/lib/runtime";
import { useHotel } from "@/lib/store";
export default function Index() {
  const params = useLocalSearchParams();
  const onboarded = useHotel((s) => s.onboarded);
  if (appMode === "production")
    return <Redirect href={{ pathname: "/workspace", params }} />;
  return <Redirect href={onboarded ? "/(tabs)/today" : "/welcome"} />;
}
