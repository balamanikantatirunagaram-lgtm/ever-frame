import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BRAND.baseUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${BRAND.baseUrl}/get-started`, lastModified: now, changeFrequency: "monthly", priority: 0.9 },
    { url: `${BRAND.baseUrl}/privacy`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    { url: `${BRAND.baseUrl}/terms`, lastModified: now, changeFrequency: "yearly", priority: 0.4 },
    {
      url: `${BRAND.baseUrl}/biometric-notice`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.4,
    },
  ];
}
