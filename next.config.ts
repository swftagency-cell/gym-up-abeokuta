import type { NextConfig } from "next";

const isStaticExport = process.env.STATIC_EXPORT === "true";
const phpBackendUrl = process.env.PHP_BACKEND_URL || "http://127.0.0.1:8000";
const usePhpBackend = process.env.USE_PHP_BACKEND !== "false";

const nextConfig: NextConfig = {
  ...(isStaticExport ? { output: "export" } : {}),
  images: {
    unoptimized: true,
  },
  ...(!isStaticExport
    ? {
        async rewrites() {
          if (!usePhpBackend) {
            return { beforeFiles: [], afterFiles: [], fallback: [] };
          }
          return {
            beforeFiles: [
              {
                source: "/api/:path*",
                destination: `${phpBackendUrl}/api/:path*`,
              },
            ],
            afterFiles: [],
            fallback: [],
          };
        },
      }
    : {}),
};

export default nextConfig;
