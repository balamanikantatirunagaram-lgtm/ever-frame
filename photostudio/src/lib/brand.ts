export const BRAND = {
  name: "Everframe",
  tagline: "Event photography delivery, built for speed and privacy.",
  legalEntity: process.env.NEXT_PUBLIC_LEGAL_ENTITY || "Everframe Studio",
  contactEmail: process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  privacyEmail: process.env.NEXT_PUBLIC_PRIVACY_EMAIL || process.env.NEXT_PUBLIC_CONTACT_EMAIL || "",
  jurisdiction: process.env.NEXT_PUBLIC_JURISDICTION || "India",
  effectiveDate: "December 21, 2026",
  baseUrl: (
    process.env.PUBLIC_EVENT_BASE_URL ||
    process.env.NEXT_PUBLIC_EVENT_BASE_URL ||
    "https://everframe-photostudio.vercel.app"
  ).replace(/\/$/, ""),
};
