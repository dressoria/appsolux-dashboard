import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["unzipper"],
  outputFileTracingIncludes: {
    "/api/sri-tax/**": ["./lib/core/sri-tax/resources/at.xsd"],
  },
};

export default nextConfig;
