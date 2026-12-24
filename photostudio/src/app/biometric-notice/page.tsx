import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicShell";
import { BRAND } from "@/lib/brand";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Biometric & Selfie Search Notice — Everframe",
  description:
    "How consent-based, on-device selfie matching works in Everframe event galleries.",
};

export default function BiometricNoticePage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <PublicHeader />

      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-6 sm:py-16">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#0e4332]/20 bg-[#e7efe9] px-3.5 py-1 text-xs font-medium text-[#0e4332]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Guest Privacy Notice
        </div>
        <h1 className="mt-3 text-4xl font-bold tracking-tight text-[#1a1d1b]">
          Biometric &amp; Selfie Search Notice
        </h1>
        <p className="mt-2 text-sm text-[#5d6058]">
          Last updated: {BRAND.effectiveDate}
        </p>

        <div className="mt-8 space-y-6 rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-6 text-sm leading-relaxed text-[#383b36] sm:p-10">
          <p>
            Selfie search (&ldquo;Find my photos&rdquo;) is completely optional and only available
            when explicitly enabled by the event photographer and explicitly consented to by you.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            {[
              {
                title: "Processed on your device",
                desc: "Your camera selfie is converted to a numeric vector directly inside your phone's browser. The raw selfie image is never uploaded to Everframe servers.",
              },
              {
                title: "Scoped to one event",
                desc: "Matches are searched strictly inside the single event whose QR code or link you opened. There is no cross-event face database.",
              },
              {
                title: "Zero training or ads",
                desc: "Neither selfies nor event photo vectors are used for advertising, profiling, or training AI models.",
              },
              {
                title: "Easy removal",
                desc: "Tap \"Request removal\" on any photo in the lightbox to ask the studio to remove it, or email our privacy contact anytime.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-[#d7d2c4] bg-[#f4f1e8]/70 p-4"
              >
                <h2 className="text-sm font-semibold text-[#0e4332]">{item.title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5d6058]">{item.desc}</p>
              </div>
            ))}
          </div>

          <section className="space-y-2.5 pt-2">
            <h2 className="text-lg font-semibold text-[#0e4332]">Retention &amp; deletion</h2>
            <p>
              Numeric embeddings extracted from event photos are stored only for that event to power
              guest matching and are automatically deleted when the photo is removed, when the event
              is deleted, or when the event expires past its retention window.
            </p>
            <p>
              Guest selfie vectors are discarded immediately after matching finishes and are never
              persisted in our database or logs.
            </p>
          </section>

          <p className="text-xs text-[#5d6058]">
            {BRAND.privacyEmail ? (
              <>
                For questions or deletion requests, email{" "}
                <a
                  href={`mailto:${BRAND.privacyEmail}`}
                  className="font-medium text-[#0e4332] underline"
                >
                  {BRAND.privacyEmail}
                </a>
                .{" "}
              </>
            ) : (
              "For deletion requests, tap Request removal on any photo in the gallery lightbox. "
            )}
            See also our{" "}
            <Link href="/privacy" className="font-medium text-[#0e4332] underline">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
