import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["better-sqlite3", "@node-rs/argon2"],
  // face photos (1024 px JPEG) are uploaded through a server action
  experimental: { serverActions: { bodySizeLimit: "3mb" } },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(nextConfig);
