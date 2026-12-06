// prisma.config.ts
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // CLI needs the Direct URL to perform migrations/push
    url: env("DIRECT_URL"),
  },
});