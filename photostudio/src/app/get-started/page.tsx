import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  Clock,
  FolderUp,
  QrCode,
  ScanFace,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicShell";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Get Started — Everframe Studio",
  description:
    "Launch your first QR-powered event photo gallery with private selfie search in under 5 minutes.",
};

const walkthrough = [
  {
    icon: UserPlus,
    step: "Step 1",
    time: "1 min",
    title: "Create your studio account",
    desc: "Sign up with your email or Google account and set your studio display name and brand color.",
  },
  {
    icon: QrCode,
    step: "Step 2",
    time: "1 min",
    title: "Create an event & download QR",
    desc: "Choose private PIN or unlisted link, watermark options, and download your logo-centered QR code or A4 PDF flyer.",
  },
  {
    icon: FolderUp,
    step: "Step 3",
    time: "2 min",
    title: "Add your event photos",
    desc: "Drag & drop JPEG/PNG/WebP photos directly, or connect a read-only Google Drive folder to sync automatically.",
  },
  {
    icon: ScanFace,
    step: "Step 4",
    time: "30 sec",
    title: "Share with guests",
    desc: "Display the QR at your venue or send the link. Guests browse or find themselves via private on-device selfie search.",
  },
];

export default function GetStartedPage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <PublicHeader />

      <main className="mx-auto max-w-5xl px-5 py-12 sm:px-6 sm:py-20">
        {/* Hero */}
        <div className="text-center">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#d7d2c4] bg-[#fbf9f3] px-3.5 py-1 text-xs font-medium text-[#0e4332]">
            <Sparkles className="h-3.5 w-3.5 text-[#b68436]" />
            Quick-start guide
          </p>
          <h1 className="mx-auto mt-5 max-w-2xl text-4xl font-bold tracking-tight text-[#1a1d1b] sm:text-5xl sm:leading-[1.08]">
            Your first live event gallery in under 5 minutes.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-base leading-relaxed text-[#5d6058]">
            Built for photographers who want guests smiling at their photos during the event — not
            chasing Google Drive links weeks later.
          </p>

          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a3326]"
            >
              Create free studio account
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] bg-[#fbf9f3] px-7 py-3.5 text-sm font-semibold text-[#0e4332] transition hover:bg-[#0e4332]/5"
            >
              Sign in to studio
            </Link>
          </div>
        </div>

        {/* 4-step walkthrough */}
        <div className="mt-14 grid gap-5 sm:grid-cols-2">
          {walkthrough.map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7efe9] text-[#0e4332]">
                    <item.icon className="h-5 w-5" strokeWidth={1.8} />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#f4f1e8] px-2.5 py-1 text-[11px] font-medium text-[#5d6058]">
                    <Clock className="h-3 w-3 text-[#b68436]" />
                    {item.step} · {item.time}
                  </span>
                </div>
                <h2 className="mt-4 text-lg font-semibold text-[#1a1d1b]">{item.title}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-[#5d6058]">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Studio vs Guest experience */}
        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-7">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">
              For photographers
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#1a1d1b]">
              Full control from one studio
            </h2>
            <ul className="mt-5 space-y-3 text-sm text-[#383b36]">
              {[
                "Logo-centered QR PNG & print-ready A4 PDF flyers",
                "Direct uploads or read-only Google Drive folder sync",
                "Server-side watermarking for previews & downloads",
                "Instant QR rotation, unpublish, and removal review",
                "Anonymous visit, search & download analytics",
                "Installable mobile PWA to manage events anywhere",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#0e4332]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-3xl bg-[#0e4332] p-7 text-[#f4f1e8]">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#e8d5ab]">
              For your guests
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight">
              Effortless &amp; genuinely private
            </h2>
            <ul className="mt-5 space-y-3 text-sm text-[#dce5df]">
              {[
                "Works immediately in any phone browser — zero app install",
                "No guest account signup or email required",
                "Consent-based selfie search runs right on their device",
                "Fast mobile lightbox with one-tap downloads",
                "One-tap removal request on any photo",
                "Hidden from search engines & protected by event PINs",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#e8d5ab]" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Bottom CTA */}
        <div className="mt-14 rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-8 text-center sm:p-10">
          <h2 className="text-2xl font-bold tracking-tight text-[#1a1d1b] sm:text-3xl">
            Start delivering galleries your clients brag about.
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5d6058]">
            Early access is free while we onboard launch studios. No credit card required.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#0a3326]"
            >
              Get started free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/privacy"
              className="inline-flex items-center justify-center rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-5 py-3 text-sm font-medium text-[#1a1d1b] transition hover:bg-[#ebe6d9]"
            >
              Review privacy policy
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
