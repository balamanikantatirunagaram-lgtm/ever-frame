import { requireStudioPage } from "@/lib/auth";
import { StudioSidebar } from "@/components/StudioSidebar";
import { StudioCacheProvider } from "@/components/StudioCacheProvider";

export default async function StudioLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireStudioPage();

  return (
    <StudioCacheProvider initialProfile={profile}>
      <div className="flex min-h-screen flex-col bg-[#f4f1e8] lg:flex-row">
        <StudioSidebar
          studioName={profile.studio_name || profile.display_name}
          email={profile.email}
          status={profile.status}
        />
        <main className="flex-1 overflow-x-hidden px-4 pb-24 pt-5 sm:px-8 lg:py-8 lg:pb-10">
          {profile.status === "pending" && (
            <div className="mb-5 rounded-xl border border-[#b68436]/30 bg-[#f5ecd8] px-4 py-3 text-sm text-[#6e4d18]">
              Your photographer account is awaiting administrator approval. You can browse settings,
              but creating events and uploading photos will unlock once approved.
            </div>
          )}
          {children}
        </main>
      </div>
    </StudioCacheProvider>
  );
}
