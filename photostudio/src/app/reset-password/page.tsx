"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Loader2 } from "lucide-react";

type Phase = "checking" | "form" | "expired" | "done";

function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const linkError = params.get("error");

  const [phase, setPhase] = useState<Phase>("checking");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (linkError) {
      setPhase("expired");
      return;
    }
    const supabase = createClient();
    let cancelled = false;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setPhase(data.session ? "form" : "expired");
      })
      .catch(() => {
        if (!cancelled) setPhase("expired");
      });
    return () => {
      cancelled = true;
    };
  }, [linkError]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords do not match.");
      return;
    }
    setSaving(true);
    try {
      const supabase = createClient();
      const { error: updateErr } = await supabase.auth.updateUser({ password });
      if (updateErr) throw updateErr;
      setPhase("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not set the new password.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f4f1e8] px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-7 sm:p-8">
        <Link href="/" className="mb-7 flex items-center gap-3">
          <img src="/logo.png" alt="Everframe" className="h-9 w-9 rounded-lg object-cover" />
          <span className="h-6 w-px bg-[#d7d2c4]" aria-hidden="true" />
          <span className="text-lg font-semibold tracking-tight text-[#0e4332]">Everframe</span>
        </Link>

        {phase === "checking" && (
          <div className="flex items-center py-10 text-sm text-[#5d6058]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#0e4332]" /> Checking your reset link…
          </div>
        )}

        {phase === "expired" && (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">This link has expired</h1>
            <p className="mt-2 text-sm text-[#5d6058]">
              Reset links work once and expire quickly. Ask for a fresh one and it will bring you back here.
            </p>
            <Link
              href="/login"
              className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#0a3326]"
            >
              Send a new reset link
            </Link>
          </div>
        )}

        {phase === "done" && (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">Password updated</h1>
            <p className="mt-2 text-sm text-[#5d6058]">
              Your new password is saved. Use it the next time you sign in.
            </p>
            <button
              type="button"
              onClick={() => {
                router.push("/events");
                router.refresh();
              }}
              className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#0a3326]"
            >
              Go to your studio
            </button>
          </div>
        )}

        {phase === "form" && (
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#1a1d1b]">Set a new password</h1>
            <p className="mt-1 text-sm text-[#5d6058]">Choose a password you have not used here before.</p>

            {error && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">New password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#1a1d1b]">Confirm new password</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Type it again"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm text-[#1a1d1b] outline-none placeholder:text-[#86897f] focus:border-[#0e4332]"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-4 py-3 text-sm font-medium text-white transition hover:bg-[#0a3326] disabled:opacity-60"
              >
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save new password
              </button>
            </form>
          </div>
        )}

        <div className="mt-6 text-center text-sm text-[#5d6058]">
          <Link href="/login" className="font-medium text-[#0e4332] hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
