import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  serverExternalPackages: ["mammoth", "sanitize-html"],
};

export default nextConfig;
