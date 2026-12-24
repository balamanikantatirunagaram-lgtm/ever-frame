import Link from "next/link";
import { BRAND } from "@/lib/brand";

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-[#d7d2c4]/70 bg-[#f4f1e8]/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-3">
          <img src="/logo.png" alt="Everframe" className="h-9 w-9 rounded-lg object-cover" />
          <span className="h-6 w-px bg-[#d7d2c4]" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-tight text-[#0e4332]">Everframe</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#5d6058] md:flex">
          <Link href="/#how-it-works" className="transition hover:text-[#0e4332]">
            How it works
          </Link>
          <Link href="/#features" className="transition hover:text-[#0e4332]">
            Features
          </Link>
          <Link href="/#privacy" className="transition hover:text-[#0e4332]">
            Privacy
          </Link>
          <Link href="/get-started" className="transition hover:text-[#0e4332]">
            Get started
          </Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <Link
            href="/login"
            className="rounded-xl px-3 py-2 text-sm font-medium text-[#0e4332] transition hover:bg-[#ebe6d9]"
          >
            Sign in
          </Link>
          <Link
            href="/signup"
            className="rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-[#0a3326]"
          >
            Start free
          </Link>
        </div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-[#d7d2c4] bg-[#fbf9f3]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-6">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <Link href="/" className="flex items-center gap-3">
              <img src="/logo.png" alt="Everframe" className="h-8 w-8 rounded-lg object-cover" />
              <span className="text-base font-semibold tracking-tight text-[#0e4332]">
                {BRAND.name}
              </span>
            </Link>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#5d6058]">
              {BRAND.tagline}
            </p>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1a1d1b]">Product</p>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5d6058]">
              <li>
                <Link href="/#how-it-works" className="hover:text-[#0e4332]">
                  How it works
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-[#0e4332]">
                  Features
                </Link>
              </li>
              <li>
                <Link href="/get-started" className="hover:text-[#0e4332]">
                  Get started
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="hover:text-[#0e4332]">
                  FAQ
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1a1d1b]">Studio</p>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5d6058]">
              <li>
                <Link href="/signup" className="hover:text-[#0e4332]">
                  Create studio account
                </Link>
              </li>
              <li>
                <Link href="/login" className="hover:text-[#0e4332]">
                  Sign in
                </Link>
              </li>
              {BRAND.contactEmail && (
                <li>
                  <a href={`mailto:${BRAND.contactEmail}`} className="hover:text-[#0e4332]">
                    {BRAND.contactEmail}
                  </a>
                </li>
              )}
            </ul>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#1a1d1b]">
              Legal &amp; Trust
            </p>
            <ul className="mt-3 space-y-2.5 text-sm text-[#5d6058]">
              <li>
                <Link href="/privacy" className="hover:text-[#0e4332]">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-[#0e4332]">
                  Terms of Service
                </Link>
              </li>
              <li>
                <Link href="/biometric-notice" className="hover:text-[#0e4332]">
                  Biometric &amp; Selfie Notice
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-[#e6e1d4] pt-6 text-xs text-[#5d6058] sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} {BRAND.legalEntity}. All rights reserved.</p>
          <p>Privacy-first event galleries · Zero app install required</p>
        </div>
      </div>
    </footer>
  );
}
