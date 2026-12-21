"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { BarChart3, Calendar, LogOut, Plus, Settings, User } from "lucide-react";

const navItems = [
  { href: "/events", label: "Events", icon: Calendar },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Studio settings", icon: Settings },
];

export function StudioSidebar({
  studioName,
  email,
  status,
}: {
  studioName: string;
  email: string;
  status: string;
}) {
  const pathname = usePathname();
  const router = useRouter();

  // Warm all primary studio route segments as soon as the shell mounts so
  // the first click paints the target layout immediately.
  useEffect(() => {
    for (const item of navItems) {
      router.prefetch(item.href);
    }
    router.prefetch("/events/new");
  }, [router]);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#d7d2c4]/80 bg-[#f4f1e8]/95 px-4 py-3 backdrop-blur lg:hidden">
        <Link href="/events" prefetch={true} className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="Everframe"
            className="h-9 w-9 shrink-0 rounded-lg object-cover"
          />
          <span className="h-7 w-px bg-[#d7d2c4]" aria-hidden="true" />
          <div className="min-w-0 leading-tight">
            <p className="text-base font-semibold tracking-tight text-[#0e4332]">Everframe</p>
            <p className="truncate text-xs text-[#5d6058]">{studioName || "Photo Studio"}</p>
          </div>
        </Link>

        <Link
          href="/settings"
          prefetch={true}
          aria-label="Studio profile and settings"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0e4332] text-white transition hover:bg-[#0a3326]"
        >
          <User className="h-4.5 w-4.5" />
        </Link>
      </header>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:min-h-screen lg:w-64 lg:flex-col lg:border-r lg:border-[#d7d2c4] lg:bg-[#fbf9f3]">
        <div className="px-5 py-6">
          <Link href="/events" prefetch={true} className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt="Everframe"
              className="h-9 w-9 shrink-0 rounded-lg border border-[#e6e1d4] object-cover"
            />
            <span className="h-7 w-px bg-[#d7d2c4]" aria-hidden="true" />
            <div className="min-w-0 leading-tight">
              <p className="text-base font-semibold tracking-tight text-[#0e4332]">Everframe</p>
              <p className="truncate text-xs text-[#5d6058]">{studioName || "Photo Studio"}</p>
            </div>
          </Link>
        </div>

        <div className="px-4 pb-4">
          <Link
            href="/events/new"
            prefetch={true}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-[#0a3326]"
          >
            <Plus className="h-4 w-4" />
            Create event
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-1">
          {navItems.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={true}
                className={`relative flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#e7efe9] text-[#0e4332]"
                    : "text-[#5d6058] hover:bg-[#f4f1e8] hover:text-[#1a1d1b]"
                }`}
              >
                {active && (
                  <span
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-[#0e4332]"
                    aria-hidden="true"
                  />
                )}
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#d7d2c4] p-4 space-y-3">
          {status === "pending" && (
            <div className="rounded-xl border border-[#b68436]/30 bg-[#f5ecd8] px-3 py-2 text-xs text-[#6e4d18]">
              Pending admin approval
            </div>
          )}

          <div>
            <p className="truncate text-xs font-medium text-[#1a1d1b]">{email}</p>
            <button
              type="button"
              onClick={handleSignOut}
              className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-[#5d6058] transition hover:bg-[#f4f1e8] hover:text-[#1a1d1b]"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Fixed Bottom Tab Bar */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-[#d7d2c4] bg-[#fbf9f3]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              prefetch={true}
              className={`relative flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium transition ${
                active ? "text-[#0e4332]" : "text-[#5d6058]"
              }`}
            >
              <item.icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{item.label}</span>
              {active && (
                <span
                  className="absolute bottom-0 h-[3px] w-12 rounded-t-full bg-[#0e4332]"
                  aria-hidden="true"
                />
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
