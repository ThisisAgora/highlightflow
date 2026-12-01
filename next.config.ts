import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Self-contained server bundle (.next/standalone) — used by the desktop app.
  output: "standalone",
  outputFileTracingRoot: __dirname,
  images: {
    // Thumbnails are hot-linked from YouTube's CDN; nothing is stored locally.
    remotePatterns: [{ protocol: "https", hostname: "i.ytimg.com" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // YouTube embeds require a Referer header (error 153 otherwise), so never use `no-referrer`.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
