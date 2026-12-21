"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { LogOut } from "lucide-react";
import { useStudioCache } from "@/components/StudioCacheProvider";

export default function StudioSettingsPage() {
  const router = useRouter();
  const { profile, setProfile } = useStudioCache();
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [form, setForm] = useState(() => ({
    display_name: profile?.display_name || "",
    studio_name: profile?.studio_name || "",
    contact_phone: profile?.contact_phone || "",
    brand_color: profile?.brand_color || "#0e4332",
  }));

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Update failed");
      if (data.profile) setProfile(data.profile);
      setMsg("Studio profile updated.");
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Update failed");
    } finally {
      setSaving(false);
    }
  }

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-4xl font-bold tracking-tight text-[#1a1d1b]">Studio settings</h1>
        <p className="mt-1 text-sm text-[#5d6058]">{profile?.email ?? ""}</p>
      </div>

      <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
        <h2 className="text-sm font-semibold text-[#1a1d1b]">Branding &amp; contact</h2>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Display name</label>
          <input
            type="text"
            required
            value={form.display_name}
            onChange={(e) => setForm({ ...form, display_name: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Studio name</label>
          <input
            type="text"
            value={form.studio_name}
            onChange={(e) => setForm({ ...form, studio_name: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Contact phone (optional)</label>
          <input
            type="text"
            value={form.contact_phone}
            onChange={(e) => setForm({ ...form, contact_phone: e.target.value })}
            className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#1a1d1b]">Brand accent color</label>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={form.brand_color}
              onChange={(e) => setForm({ ...form, brand_color: e.target.value })}
              className="h-9 w-12 cursor-pointer rounded-lg border border-[#d7d2c4] bg-transparent"
            />
            <span className="font-mono text-xs text-[#5d6058]">{form.brand_color}</span>
          </div>
        </div>

        {msg && <p className="text-xs font-medium text-[#0e4332]">{msg}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-[#0e4332] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#0a3326] disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save changes"}
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border-[1.5px] border-[#0e4332] px-4 py-2 text-sm font-medium text-[#0e4332] transition hover:bg-[#0e4332]/5 lg:hidden"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </div>
      </form>
    </div>
  );
}
