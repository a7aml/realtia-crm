import type { NextConfig } from "next";
import { serverEnv } from "./src/config/server-env";
import { env } from "./src/lib/env";
import { buildSecurityHeaders } from "./src/lib/security-headers";

const securityHeaders = buildSecurityHeaders({
  isProduction: process.env.NODE_ENV === "production",
  socketUrl: env.NEXT_PUBLIC_SOCKET_URL,
  cloudinaryCloudName: env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
});

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      { source: "/(.*)", headers: securityHeaders },
      // The admin area is not linked anywhere; keep it out of search engines.
      {
        source: "/admin/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
  // The browser only talks to this site. /api/* is forwarded to the API, so
  // its httpOnly cookies are first-party (they would not be sent cross-site).
  async rewrites() {
    return [
      // The live notifications connection (ADR 0010). Next.js would redirect
      // "/api/socket.io/" to drop the slash, so the client asks without it
      // and the slash the API expects is put back here.
      {
        source: "/api/socket.io",
        destination: `${serverEnv.API_ORIGIN}/api/socket.io/`,
      },
      {
        source: "/api/:path*",
        destination: `${serverEnv.API_ORIGIN}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
