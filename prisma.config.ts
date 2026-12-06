// prisma.config.ts
import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    // CLI needs the Direct URL to perform migrations/push; fall back safely during `prisma generate`
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});