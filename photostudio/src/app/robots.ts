import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/get-started", "/privacy", "/terms", "/biometric-notice"],
        disallow: [
          "/e/",
          "/q/",
          "/api/",
          "/auth/",
          "/events",
          "/analytics",
          "/settings",
        ],
      },
    ],
    sitemap: `${BRAND.baseUrl}/sitemap.xml`,
  };
}
