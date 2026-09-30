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

  return project("Karibu Stay", { resources: [database, propertyFiles, api] });
});
