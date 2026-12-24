import type { Metadata } from "next";
import Link from "next/link";
import { PublicFooter, PublicHeader } from "@/components/PublicShell";
import { BRAND } from "@/lib/brand";

export const revalidate = 86400;

export const metadata: Metadata = {
  title: "Privacy Policy — Everframe",
  description:
    "How Everframe handles photographer accounts, event photos, Google Drive read-only sync, and consent-based on-device selfie search.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-[#f4f1e8] text-[#1a1d1b]">
      <PublicHeader />

      <main className="mx-auto max-w-3xl px-5 py-12 sm:px-6 sm:py-16">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#b68436]">Legal</p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-[#1a1d1b]">Privacy Policy</h1>
        <p className="mt-2 text-sm text-[#5d6058]">
          Effective date: {BRAND.effectiveDate} · Operated by {BRAND.legalEntity}
        </p>

        <div className="mt-8 space-y-8 rounded-3xl border border-[#d7d2c4] bg-[#fbf9f3] p-6 text-sm leading-relaxed text-[#383b36] sm:p-10">
          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">1. Overview</h2>
            <p>
              {BRAND.name} helps event photographers organize and deliver private photo galleries to
              guests via QR codes and links. We design every feature around minimal data collection,
              strict event isolation, and explicit guest consent.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">2. Information we collect</h2>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Photographer account data:</strong> email address, display name, studio
                name, optional phone number, and authentication identifiers (managed via Supabase
                Auth).
              </li>
              <li>
                <strong>Event &amp; media content:</strong> event titles, dates, access settings,
                uploaded images, thumbnails, optional watermarks, and file metadata (filename, size,
                dimensions, SHA-256 deduplication hash).
              </li>
              <li>
                <strong>Guest usage &amp; anonymous analytics:</strong> pseudonymous session
                identifiers, QR visit counts, gallery views, download requests, and selfie search
                attempt counts. Raw selfie images are never stored in analytics.
              </li>
              <li>
                <strong>Removal requests:</strong> optional contact email and reason provided when a
                guest submits a photo removal request.
              </li>
            </ul>
          </section>

          <section className="space-y-2.5 rounded-2xl border border-[#0e4332]/20 bg-[#e7efe9]/50 p-5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              3. Google API Services &amp; Limited Use disclosure
            </h2>
            <p>
              When a photographer chooses to sign in with Google or connect a Google Drive folder,
              Everframe accesses only the minimum data requested:
            </p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Google Sign-In:</strong> basic profile identity (email address and name) to
                authenticate your studio account.
              </li>
              <li>
                <strong>Google Drive sync (<code>drive.readonly</code>):</strong> read-only access
                solely to list and import image files from the specific Drive folder(s) you connect
                to an Everframe event. Everframe never modifies, moves, or deletes files in your
                Google Drive. OAuth refresh tokens are encrypted at rest with AES-256-GCM and may
                be revoked at any time from your event settings or Google Account permissions.
              </li>
              <li>
                <strong>Google Photos Picker (<code>photospicker.mediaitems.readonly</code>):</strong>{" "}
                one-time read-only access strictly to the specific photos you manually select in
                Google&apos;s official Photos Picker UI for import into an event. Everframe cannot
                browse your broader Google Photos library and does not store a Google Photos refresh
                token.
              </li>
            </ul>
            <p className="font-medium text-[#0e4332]">
              Everframe&apos;s use and transfer to any other app of information received from Google
              APIs will adhere to the{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Google API Services User Data Policy
              </a>
              , including the Limited Use requirements.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              4. Selfie search &amp; biometric data
            </h2>
            <p>
              When enabled by the photographer, guests may opt in to consent-based selfie matching.
              Selfie detection and embedding run directly on the guest&apos;s device in the browser
              — raw selfie photos are never uploaded to or stored on Everframe servers, never used
              for cross-event tracking, and never used to train AI models. For full details, read our{" "}
              <Link href="/biometric-notice" className="font-medium text-[#0e4332] underline">
                Biometric &amp; Selfie Search Notice
              </Link>
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">5. Service providers</h2>
            <p>We rely on trusted infrastructure providers to operate Everframe:</p>
            <ul className="list-disc space-y-1.5 pl-5">
              <li>
                <strong>Supabase:</strong> authentication, PostgreSQL database, and vector search
                storage with row-level security.
              </li>
              <li>
                <strong>Cloudflare R2:</strong> private object storage for originals, thumbnails,
                and watermarked previews served via short-lived signed URLs.
              </li>
              <li>
                <strong>Vercel:</strong> application hosting, CDN delivery, and edge routing.
              </li>
              <li>
                <strong>Google APIs:</strong> optional OAuth sign-in and photographer-authorized
                Drive imports.
              </li>
            </ul>
            <p>We never sell personal data or display third-party advertising.</p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">
              6. Data retention, access control &amp; deletion
            </h2>
            <p>
              Events can be protected with private access codes, unlisted links, watermarking, and
              instant QR revocation. Events expire automatically after their configured retention
              period. Photographers can delete individual photos or entire events (which purges
              associated R2 media and database records). Guests may request photo removal directly
              from any event lightbox
              {BRAND.privacyEmail ? (
                <>
                  {" "}
                  or by emailing{" "}
                  <a
                    href={`mailto:${BRAND.privacyEmail}`}
                    className="font-medium text-[#0e4332] underline"
                  >
                    {BRAND.privacyEmail}
                  </a>
                </>
              ) : null}
              .
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">7. Security</h2>
            <p>
              All traffic is encrypted over HTTPS. Access codes are hashed with salted scrypt, Drive
              tokens are encrypted with AES-256-GCM, private media requires short-lived signed URLs,
              and administrative actions are recorded in an append-only audit log.
            </p>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-lg font-semibold text-[#0e4332]">8. Your rights &amp; contact</h2>
            <p>
              Depending on your jurisdiction, you may have the right to access, correct, export, or
              delete personal data associated with your account or photos.{" "}
              {BRAND.privacyEmail ? (
                <>
                  Contact us at{" "}
                  <a
                    href={`mailto:${BRAND.privacyEmail}`}
                    className="font-medium text-[#0e4332] underline"
                  >
                    {BRAND.privacyEmail}
                  </a>{" "}
                  with any privacy request.
                </>
              ) : (
                "Guests can submit removal requests directly from any event photo lightbox, and studio owners can delete events or photos anytime from their workspace."
              )}{" "}
              We will update this policy whenever our practices change.
            </p>
          </section>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
