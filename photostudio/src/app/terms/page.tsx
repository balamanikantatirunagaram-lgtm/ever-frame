import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter, PublicHeader } from "@/components/PublicShell";
import { BRAND } from "@/lib/brand";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Terms of Service — Everframe",
  description: "Terms governing use of the Everframe event photography delivery platform.",
};

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <PublicHeader />

      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">Legal</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-[#1a1d1b]">Terms of Service</h1>
        <p className="mt-2 text-sm text-[#5d6058]">
          Effective date: {BRAND.effectiveDate} · Operated by {BRAND.legalEntity}
        </p>

        <div className="mt-8 space-y-8 rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-6 text-sm leading-relaxed text-[#383b36] sm:p-10">
          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">1. Acceptance of terms</h2>
            <p>
              By creating a studio account or accessing {BRAND.name}, you agree to these Terms of
              Service and our{" "}
              <Link href="/privacy" className="font-medium text-[#0e4332] underline">
                Privacy Policy
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">2. Accounts &amp; approvals</h2>
            <p>
              You are responsible for safeguarding your login credentials and all activity under
              your studio account. We may approve, limit, or suspend accounts to protect platform
              security, prevent abuse, or comply with applicable law.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              3. Content ownership &amp; photographer responsibilities
            </h2>
            <p>
              You retain full ownership of all photographs you upload or connect from Google Drive.
              By uploading content, you grant {BRAND.name} a limited, non-exclusive license to host,
              optimize (thumbnails/watermarks), index (when face search is enabled by you), and
              deliver that content solely to authorized guests of the corresponding event.
            </p>
            <p>
              You represent that you have all necessary rights, event client permissions, and
              consents required under applicable privacy laws (including biometric consent where
              applicable) before uploading photos or enabling selfie search.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">4. Acceptable use</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>Do not upload illegal, non-consensual, infringing, or harmful content.</li>
              <li>Do not attempt to bypass access codes, signed URLs, or rate limits.</li>
              <li>Do not scrape, harvest, or redistribute guest data or event galleries.</li>
              <li>Promptly review and honor legitimate guest removal requests.</li>
            </ul>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              5. Service availability &amp; backups
            </h2>
            <p>
              Everframe is designed for reliable delivery, but we do not guarantee uninterrupted
              operation and are not your sole archival backup. Always keep master copies of your
              original event photographs.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">6. Termination &amp; removal</h2>
            <p>
              You may delete your events or request account deletion at any time. We may suspend or
              remove content that violates these Terms or creates a privacy or security risk.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              7. Limitation of liability &amp; governing law
            </h2>
            <p>
              To the maximum extent permitted by law, {BRAND.name} is provided &ldquo;as is&rdquo;
              without warranties of any kind, and {BRAND.legalEntity} shall not be liable for
              indirect, incidental, or consequential damages. These Terms are governed by the laws
              of {BRAND.jurisdiction}.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">8. Contact</h2>
            <p>
              {BRAND.contactEmail ? (
                <>
                  Questions about these Terms can be sent to{" "}
                  <a
                    href={`mailto:${BRAND.contactEmail}`}
                    className="font-medium text-[#0e4332] underline"
                  >
                    {BRAND.contactEmail}
                  </a>
                  .
                </>
              ) : (
                "Questions about these Terms can be raised through your Everframe Studio support contact."
              )}
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
