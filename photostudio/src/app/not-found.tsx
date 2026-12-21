import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f1e8] px-6 text-center text-[#1a1d1b]">
      <img src="/logo.png" alt="Everframe" className="h-12 w-12 rounded-xl object-cover" />
      <p className="mt-6 text-xs font-semibold uppercase tracking-widest text-[#b68436]">404</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-[#5d6058]">
        This link may have expired, been rotated by the studio, or moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0a3326]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back home
        </Link>
        <Link
          href="/login"
          className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-5 py-2.5 text-sm font-medium text-[#1a1d1b] transition hover:bg-[#ebe6d9]"
        >
          Studio sign in
        </Link>
      </div>
    </div>
  );
}
