import type { Metadata, Viewport } from "next";
import { PwaRegister } from "@/components/PwaRegister";
import { PwaInstallBanner } from "@/components/PwaInstallBanner";
import { BRAND } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(BRAND.baseUrl),
  title: {
    default: "Everframe — Event Photography Delivery",
    template: "%s",
  },
  description:
    "Upload once, share a branded QR code, sync Google Drive, and deliver fast mobile photo galleries with private on-device selfie search.",
  applicationName: "Everframe",
  openGraph: {
    type: "website",
    siteName: "Everframe",
    title: "Everframe — Upload once. Every guest finds their moments.",
    description:
      "Branded QR event galleries, Google Drive sync, and private on-device selfie search — zero app install required.",
    url: BRAND.baseUrl,
  },
  twitter: {
    card: "summary_large_image",
    title: "Everframe — Event Photography Delivery",
    description:
      "Branded QR event galleries, Google Drive sync, and private on-device selfie search.",
  },
  appleWebApp: {
    capable: true,
    title: "Everframe",
    statusBarStyle: "default",
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0e4332",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <PwaRegister />
        {children}
        <PwaInstallBanner />
      </body>
    </html>
  );
}
