/** Demo builds are for fictional local data. Store builds remain closed until
 * authenticated server-backed hotel operations replace the demo store. */
export const appMode =
  process.env.EXPO_PUBLIC_APP_MODE === "production" ? "production" : "demo";
