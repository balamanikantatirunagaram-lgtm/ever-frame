"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [studioName, setStudioName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [googleLoading, setGoogleLoading] = useState(false);
  const [done, setDone] = useState(false);

  async function handleGoogleSignup() {
    setError("");
    setGoogleLoading(true);
    try {
      const supabase = createClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?next=/events`,
        },
      });
      if (oauthErr) throw oauthErr;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google sign-up");
      setGoogleLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const supabase = createClient();
      const { error: signUpErr } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?next=/events`,
          data: {
            full_name: fullName.trim(),
            studio_name: studioName.trim(),
          },
        },
      });
      if (signUpErr) throw signUpErr;
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create account");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f1e8] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-7 sm:p-8">
        <Link href="/" className="mb-7 flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Everframe"
            className="h-9 w-9 rounded-lg object-cover"
          />
          <span className="h-6 w-px bg-[#d7d2c4]" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-tight text-[#0e4332]">Everframe</span>
        </Link>

        {done ? (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">Check your inbox</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#5d6058]">
              We sent a verification link to <strong className="text-[#1a1d1b]">{email}</strong>. Click the link to activate
              your photographer studio and start creating events.
            </p>
            <Link
              href="/login"
              className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#0a3326]"
            >
              Go to sign in
            </Link>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">Create your studio</h1>
            <p className="mt-1 text-sm text-[#5d6058]">
              Register as a photographer to create event galleries and QR codes.
            </p>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">Your name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Mehta"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">Studio name</label>
                <input
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Mehta Photography"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="studio@example.com"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">Password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#0a3326] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                Create account
              </button>
            </form>

            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-[#d7d2c4]" />
              <span className="text-xs text-[#5d6058]">or</span>
              <div className="h-px flex-1 bg-[#d7d2c4]" />
            </div>

            <button
              type="button"
              disabled={googleLoading}
              onClick={handleGoogleSignup}
              className="flex w-full items-center justify-center gap-2.5 rounded-xl border-[1.5px] border-[#0e4332] bg-transparent px-4 py-2.5 text-sm font-medium text-[#0e4332] transition hover:bg-[#0e4332]/5 disabled:opacity-60"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              {googleLoading ? "Redirecting…" : "Sign up with Google"}
            </button>
            <p className="mt-2.5 text-center text-[11px] text-[#5d6058]">
              Google sign-up is separate from connecting an event&apos;s Drive folder.
            </p>

            <p className="mt-6 text-center text-sm text-[#5d6058]">
              Already have an account?{" "}
              <Link href="/login" className="font-medium text-[#0e4332] hover:underline">
                Sign in
              </Link>
            </p>
            <p className="mt-3 text-center text-[11px] text-[#5d6058]">
              By creating an account, you agree to our{" "}
              <Link href="/terms" className="underline hover:text-[#0e4332]">
                Terms
              </Link>{" "}
              and{" "}
              <Link href="/privacy" className="underline hover:text-[#0e4332]">
                Privacy Policy
              </Link>
              .
            </p>
          </>
        )}
      </div>
    </div>
  );
}
