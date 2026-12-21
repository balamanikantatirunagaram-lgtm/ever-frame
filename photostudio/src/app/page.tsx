import Link from "next/link";
import { ArrowRight, QrCode, ScanFace, ShieldCheck, Sparkles } from "lucide-react";

// Statically prerendered & edge-cached. Signed-in users are redirected to /events
// by middleware via local JWT verification (zero Supabase calls on /).
export const revalidate = 3600;

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5 sm:px-6 sm:py-6">
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Everframe"
            className="h-9 w-9 rounded-lg object-cover"
          />
          <span className="h-6 w-px bg-[#d7d2c4]" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-tight text-[#0e4332]">Everframe</span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link
            href="/login"
            className="rounded-xl px-3.5 py-2 text-sm font-medium text-[#0e4332] transition hover:bg-[#ebe6d9]"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#0a3326]"
          >
            Get started
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:px-6 sm:pt-16">
        <div className="max-w-2xl">
          <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#d7d2c4] bg-[#fbf9f3] px-3.5 py-1 text-xs font-medium text-[#0e4332]">
            <Sparkles className="h-3.5 w-3.5 text-[#b68436]" />
            Event photography delivery
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b] sm:text-6xl sm:leading-[1.06]">
            Upload once. Every guest finds their moments.
          </h1>
          <p className="mt-5 text-base leading-relaxed text-[#5d6058] sm:text-lg">
            Create an event, share a stable QR code, upload directly or connect Google Drive, and
            let guests browse fast mobile galleries or find themselves with a quick selfie — zero
            app install required.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-6 py-3.5 text-sm font-medium text-white transition hover:bg-[#0a3326]"
            >
              Get started free
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] bg-transparent px-6 py-3.5 text-sm font-medium text-[#0e4332] transition hover:bg-[#0e4332]/5"
            >
              Sign in to studio
            </Link>
          </div>
        </div>

        {/* Unified divided feature strip matching the dashboard KPI aesthetic */}
        <div className="mt-16 grid overflow-hidden rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] sm:mt-20 sm:grid-cols-3 sm:divide-x sm:divide-[#d7d2c4]">
          {[
            {
              icon: QrCode,
              title: "Stable event QR codes",
              desc: "Download high-res PNG or branded printable A4 PDF flyers. Update photos anytime without reprinting.",
            },
            {
              icon: ScanFace,
              title: "Private selfie search",
              desc: "On-device consent-based face matching — raw selfies never leave the guest's phone.",
            },
            {
              icon: ShieldCheck,
              title: "Private by default",
              desc: "Access-code locks, short-lived signed URLs, watermarking, and instant revocation controls.",
            },
          ].map((item, idx) => (
            <div
              key={item.title}
              className={`p-6 sm:p-7 ${idx > 0 ? "border-t border-[#d7d2c4] sm:border-t-0" : ""}`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7efe9] text-[#0e4332]">
                <item.icon className="h-5 w-5" strokeWidth={1.8} />
              </div>
              <h2 className="mt-4 text-base font-semibold text-[#1a1d1b]">{item.title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5d6058]">{item.desc}</p>
            </div>
          ))}
        </div>

        <p className="mt-14 text-center text-xs text-[#5d6058]">
          Everframe · Designed for modern wedding &amp; event studios
        </p>
      </main>
    </div>
  );
}
