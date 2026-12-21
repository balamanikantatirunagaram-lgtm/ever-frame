import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Camera,
  Check,
  ChevronDown,
  HardDrive,
  Lock,
  QrCode,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from "lucide-react";
import { PublicFooter, PublicHeader } from "@/components/PublicShell";

// Statically prerendered & edge-cached. Signed-in users are redirected to /events
// by middleware via local JWT verification (zero Supabase calls on /).
export const revalidate = 3600;

const features = [
  {
    icon: QrCode,
    title: "Logo-centered QR & A4 flyers",
    desc: "Generate high-resolution QR codes with your Everframe mark and print-ready A4 PDF flyers. Rotate links anytime without reprinting signage.",
  },
  {
    icon: ScanFace,
    title: "Private selfie search",
    desc: "Consent-based face matching runs directly on the guest's phone. Raw selfies never leave the device and never enter our database.",
  },
  {
    icon: HardDrive,
    title: "Google Drive folder sync",
    desc: "Upload straight to fast cloud storage or connect a read-only Google Drive folder to import event shoots automatically.",
  },
  {
    icon: Lock,
    title: "Access codes & watermarks",
    desc: "Lock galleries behind a private event PIN, add server-side preview or download watermarks, and revoke access instantly.",
  },
  {
    icon: BarChart3,
    title: "Anonymous studio analytics",
    desc: "Track QR scans, gallery visits, selfie searches, and downloads per event without collecting personal guest profiles.",
  },
  {
    icon: Smartphone,
    title: "Installable mobile PWA",
    desc: "Manage events on the go straight from your home screen. Guests open galleries in any mobile browser with zero app install.",
  },
];

const faqs = [
  {
    q: "Do guests need to download an app or create an account?",
    a: "No. Guests scan your event QR code or open the link right in their mobile browser, enter the optional event PIN, and immediately browse or find their photos.",
  },
  {
    q: "What happens to a guest's selfie when they search for photos?",
    a: "Face detection and embedding happen directly inside the guest's browser on their device. The raw selfie image is never uploaded, never saved, and never used for training.",
  },
  {
    q: "Does Google Drive sync modify or delete my original files?",
    a: "Never. Everframe requests read-only Drive access solely to copy image files from the specific folder you choose into your event gallery.",
  },
  {
    q: "Are event galleries searchable on Google?",
    a: "No. Private event pages and QR routes are blocked from search engine crawlers and protected by unlisted opaque links, optional PIN codes, and short-lived signed image URLs.",
  },
  {
    q: "Can a guest ask to have a photo removed?",
    a: "Yes. Every photo lightbox includes a one-tap Request removal action that notifies your studio in the event's Requests tab.",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <PublicHeader />

      {/* Hero */}
      <section className="mx-auto max-w-6xl px-5 pb-16 pt-10 sm:px-6 sm:pb-24 sm:pt-16">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#d7d2c4] bg-[#fbf9f3] px-3.5 py-1 text-xs font-medium text-[#0e4332]">
              <Sparkles className="h-3.5 w-3.5 text-[#b68436]" />
              Built for wedding &amp; event studios
            </p>
            <h1 className="mt-5 text-4xl font-bold tracking-tight text-[#1a1d1b] sm:text-6xl sm:leading-[1.05]">
              Upload once. Every guest finds their moments.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#5d6058] sm:text-lg">
              Deliver stunning mobile galleries with a single branded QR code, direct upload or
              Google Drive sync, and private on-device selfie search — no app install required.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/signup"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#0a3326]"
              >
                Start free — early access
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/get-started"
                className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] bg-[#fbf9f3] px-6 py-3.5 text-sm font-semibold text-[#0e4332] transition hover:bg-[#0e4332]/5"
              >
                See how to get started
              </Link>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#5d6058]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#0e4332]" />
                Zero app install for guests
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#0e4332]" />
                Raw selfies stay on-device
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[#0e4332]" />
                Private by default
              </span>
            </div>
          </div>

          {/* Editorial Product Preview Card */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-sm rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 shadow-[0_24px_60px_-28px_rgba(14,67,50,0.28)]">
              <div className="flex items-center justify-between border-b border-[#e6e1d4] pb-4">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/logo.png"
                    alt="Everframe"
                    className="h-8 w-8 rounded-lg border border-[#e6e1d4] object-cover"
                  />
                  <div className="leading-tight">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#b68436]">
                      Live gallery
                    </p>
                    <p className="text-sm font-semibold text-[#1a1d1b]">Ananya &amp; Rohan</p>
                  </div>
                </div>
                <span className="rounded-full bg-[#e7efe9] px-2.5 py-0.5 text-[11px] font-medium text-[#0e4332]">
                  PIN protected
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2">
                {[
                  "from-[#d7e2db] to-[#b8cbbd]",
                  "from-[#f1e5cd] to-[#dfd0b1]",
                  "from-[#e6e1d4] to-[#cfc8b6]",
                  "from-[#ebe6d9] to-[#d9d2c0]",
                  "from-[#cfddd4] to-[#adc2b4]",
                  "from-[#efe3ca] to-[#dac39a]",
                ].map((grad, idx) => (
                  <div
                    key={idx}
                    className={`relative aspect-[4/5] rounded-xl bg-gradient-to-br ${grad} p-2`}
                  >
                    {idx === 1 && (
                      <span className="absolute right-1.5 top-1.5 rounded-full bg-[#0e4332] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                        Match
                      </span>
                    )}
                    {idx === 4 && (
                      <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-white/85 px-1.5 py-0.5 text-[9px] font-medium text-[#0e4332]">
                        <Camera className="h-2.5 w-2.5" />
                        HD
                      </span>
                    )}
                  </div>
                ))}
              </div>

              <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-[#d7d2c4] bg-[#f4f1e8] p-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white p-1.5 shadow-xs">
                    <QrCode className="h-full w-full text-[#0e4332]" strokeWidth={1.8} />
                  </div>
                  <div className="leading-tight">
                    <p className="text-xs font-semibold text-[#1a1d1b]">Scan to view photos</p>
                    <p className="mt-0.5 text-[11px] text-[#5d6058]">1,240 photos · Instant search</p>
                  </div>
                </div>
                <span className="rounded-lg bg-[#0e4332] px-2.5 py-1.5 text-[11px] font-semibold text-white">
                  Find me
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-t border-[#d7d2c4] bg-[#fbf9f3] py-16 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">
              How it works
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#1a1d1b] sm:text-4xl">
              From memory card to every guest&apos;s phone in three steps.
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {[
              {
                num: "01",
                title: "Create your event & QR",
                desc: "Set your title, date, optional access code, watermark rules, and download your branded QR code or A4 printable flyer.",
              },
              {
                num: "02",
                title: "Upload or sync Drive",
                desc: "Drag & drop JPEG, PNG, or WebP batches straight to fast cloud storage, or connect a read-only Google Drive folder.",
              },
              {
                num: "03",
                title: "Guests scan & download",
                desc: "Guests scan once, browse or run a private on-device selfie search, and download full-resolution or watermarked memories.",
              },
            ].map((step) => (
              <div
                key={step.num}
                className="rounded-2xl border border-[#d7d2c4] bg-[#f4f1e8]/60 p-6 sm:p-7"
              >
                <span className="font-mono text-sm font-semibold text-[#b68436]">{step.num}</span>
                <h3 className="mt-3 text-lg font-semibold text-[#1a1d1b]">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#5d6058]">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-24">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">
              Features
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#1a1d1b] sm:text-4xl">
              Everything your studio needs, nothing that slows it down.
            </h2>
          </div>
          <Link
            href="/get-started"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0e4332] hover:underline"
          >
            View quick-start guide
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <div
              key={f.title}
              className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6 transition hover:border-[#0e4332]/40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e7efe9] text-[#0e4332]">
                <f.icon className="h-5 w-5" strokeWidth={1.8} />
              </div>
              <h3 className="mt-4 text-base font-semibold text-[#1a1d1b]">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5d6058]">{f.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy trust band */}
      <section id="privacy" className="bg-[#0e4332] py-16 text-[#f4f1e8] sm:py-24">
        <div className="mx-auto max-w-6xl px-5 sm:px-6">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <p className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-medium text-[#e8d5ab]">
                <ShieldCheck className="h-3.5 w-3.5" />
                Privacy by design
              </p>
              <h2 className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl">
                Built so guests actually trust scanning your QR code.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#dce5df] sm:text-base">
                Unlike legacy photo-sharing tools that upload guest selfies to remote AI clouds,
                Everframe processes selfie matching on the guest&apos;s own device and keeps every
                event isolated, signed, and revocable.
              </p>
              <div className="mt-6 flex flex-wrap gap-4 text-sm">
                <Link href="/privacy" className="font-semibold text-[#e8d5ab] underline">
                  Read Privacy Policy
                </Link>
                <Link href="/biometric-notice" className="font-semibold text-white/90 underline">
                  Biometric &amp; Selfie Notice
                </Link>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:col-span-6">
              {[
                {
                  title: "On-device selfies",
                  desc: "Raw selfie images stay inside the guest's browser — never saved, logged, or trained on.",
                },
                {
                  title: "Short-lived signed URLs",
                  desc: "Private media never uses public bucket URLs. Every view and download is authorized.",
                },
                {
                  title: "Read-only Drive sync",
                  desc: "AES-256-GCM encrypted OAuth tokens. We never edit or delete files in Google Drive.",
                },
                {
                  title: "Instant revocation",
                  desc: "Rotate a QR code, unpublish an event, or handle a guest removal request in one tap.",
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs"
                >
                  <h3 className="text-sm font-semibold text-white">{item.title}</h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#dce5df]">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Early Access */}
      <section className="mx-auto max-w-4xl px-5 py-16 sm:px-6 sm:py-24">
        <div className="rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-8 text-center sm:p-12">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">
            Early access
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#1a1d1b] sm:text-4xl">
            Free for launch studios.
          </h2>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-[#5d6058]">
            We&apos;re onboarding our first wave of wedding and event photographers. Start creating
            events today with no credit card required while we finalize studio plans.
          </p>
          <div className="mx-auto mt-6 grid max-w-xl gap-2.5 text-left text-sm sm:grid-cols-2">
            {[
              "Branded logo QR & A4 PDF flyers",
              "Direct R2 upload & Google Drive sync",
              "Private PIN access & watermarks",
              "Consent-based on-device selfie search",
              "Guest removal requests workflow",
              "Anonymous per-event analytics",
            ].map((perk) => (
              <div key={perk} className="flex items-center gap-2 text-[#383b36]">
                <Check className="h-4 w-4 shrink-0 text-[#0e4332]" />
                <span>{perk}</span>
              </div>
            ))}
          </div>
          <Link
            href="/signup"
            className="mt-8 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0a3326]"
          >
            Claim early studio access
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-[#d7d2c4] bg-[#fbf9f3]/60 py-16 sm:py-20">
        <div className="mx-auto max-w-3xl px-5 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight text-[#1a1d1b]">
            Frequently asked questions
          </h2>
          <div className="mt-10 divide-y divide-[#d7d2c4] rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3]">
            {faqs.map((item) => (
              <details key={item.q} className="group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-[#1a1d1b]">
                  <span>{item.q}</span>
                  <ChevronDown className="h-4 w-4 shrink-0 text-[#5d6058] transition group-open:rotate-180" />
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-[#5d6058]">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-5xl px-5 py-16 text-center sm:px-6 sm:py-24">
        <h2 className="text-3xl font-bold tracking-tight text-[#1a1d1b] sm:text-5xl">
          Ready for your next event?
        </h2>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#5d6058] sm:text-base">
          Set up your studio account and generate your first event QR flyer in under five minutes.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            href="/signup"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#0a3326]"
          >
            Create free studio account
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/get-started"
            className="inline-flex items-center justify-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] px-6 py-3.5 text-sm font-semibold text-[#0e4332] transition hover:bg-[#0e4332]/5"
          >
            Explore quick-start guide
          </Link>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
