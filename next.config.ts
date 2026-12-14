import { withPayload } from "@payloadcms/next/withPayload";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // No sharp on Workers. Images are served as uploaded.
    unoptimized: true,
    localPatterns: [{ pathname: "/api/media/file/**" }, { pathname: "/**" }],
  },
  // Packages with workerd-specific code: https://opennext.js.org/cloudflare/howtos/workerd
  serverExternalPackages: ["jose", "pg-cloudflare"],
  // desk.pasto.hair serves the owner panel at its root.
  async rewrites() {
    const desk = [{ type: "host" as const, value: "desk.pasto.hair" }];
    return {
      beforeFiles: [
        { source: "/", has: desk, destination: "/desk" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ".cjs": [".cts", ".cjs"],
      ".js": [".ts", ".tsx", ".js", ".jsx"],
      ".mjs": [".mts", ".mjs"],
    };
    return webpackConfig;
  },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
