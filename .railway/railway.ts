import { bucket, defineRailway, github, postgres, project, service } from "railway/iac";

export default defineRailway((ctx) => {
  const database = postgres("postgres");
  const propertyFiles = bucket("property-files", { region: "ams" });
  const api = service("api", {
    source: github("tympersie22/karibu-stay", {
      branch: "main",
      rootDirectory: "services/api",
    }),
    start: "npm start",
    preDeploy: "npm run db:migrate",
    healthcheck: "/ready",
    healthcheckTimeout: 120,
    replicas: ctx.environment === "production" ? 2 : 1,
    env: {
      NODE_ENV: "production",
      APP_ENV: ctx.environment,
      DATABASE_URL: database.env.DATABASE_URL,
    },
  });

  // This production-only site is a safe setup gate until staff auth and PMS APIs exist.
  // Declaring the existing service prevents a whole-project IaC apply from removing it.
  const web = ctx.environment === "production"
    ? service("karibu-stay", {
        source: github("tympersie22/karibu-stay", { branch: "main" }),
        build: "npm run build",
        healthcheck: "/",
        env: {
          EXPO_PUBLIC_APP_MODE: "production",
          RAILPACK_NODE_NPM_INSTALL: "npm ci",
        },
      })
    : null;

  return project("Karibu Stay", {
    resources: web ? [database, propertyFiles, api, web] : [database, propertyFiles, api],
  });
});
