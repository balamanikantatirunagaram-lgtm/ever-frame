import type { NextConfig } from "next";
import path from "node:path";
import fs from "node:fs";

// Load shared root /Users/balaaa/everframe/.env without duplicating secrets
const rootEnvPath = path.resolve(process.cwd(), "../.env");
if (fs.existsSync(rootEnvPath) && typeof process.loadEnvFile === "function") {
  process.loadEnvFile(rootEnvPath);
}

const nextConfig: NextConfig = {
  // Expose ONLY non-secret public variables to the browser bundle
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    NEXT_PUBLIC_EVENT_BASE_URL:
      process.env.PUBLIC_EVENT_BASE_URL ?? process.env.NEXT_PUBLIC_EVENT_BASE_URL ?? "http://localhost:3000",
    // Face models + ORT runtime. Empty means public/face/; an R2/CDN prefix keeps
    // the ~31 MB of assets off the Vercel bandwidth bill.
    NEXT_PUBLIC_FACE_MODEL_BASE: process.env.NEXT_PUBLIC_FACE_MODEL_BASE ?? "",
  },
  images: {
    unoptimized: true,
  },
  // Keep dynamic & static route segments in the browser router cache so repeat
  // in-app navigation paints instantaneously from memory with 0 network requests.
  experimental: {
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
  },
  // Face models and onnxruntime wasm bundle are served from /face/.
  // ~29.6 MB raw / ~17.9 MB gzipped over CDN, downloaded once and cached forever.
  // Intentionally no COOP/COEP here: those headers only take effect on HTML documents
  // (where require-corp would block cross-origin R2 images), so ORT runs single-threaded SIMD.
  async headers() {
    return [
      {
        source: "/face/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=31536000, immutable" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
      {
        source: "/(login|signup|get-started|privacy|terms|biometric-notice)",
        headers: [
          {
            key: "Cache-Control",
            value: "public, s-maxage=3600, stale-while-revalidate=86400",
          },
        ],
      },
    ];
  },
  serverExternalPackages: ["sharp"],
  outputFileTracingIncludes: {
    "/api/events/[id]/qr": ["./public/logo.png"],
  },
};

export default nextConfig;
