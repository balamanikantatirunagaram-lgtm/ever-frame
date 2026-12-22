"use client";

import { useMemo, useState } from "react";
import {
  Check,
  Code2,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  MapPin,
  Monitor,
  Palette,
  ScanFace,
  Smartphone,
  Sparkles,
} from "lucide-react";
import {
  type EventFontStyle,
  type EventLayoutId,
  type EventPageConfig,
  type EventThemeId,
  STARTER_HTML_TEMPLATES,
  THEME_PRESETS,
  buildSandboxedHtmlDoc,
  normalizePageConfig,
  resolveThemePalette,
} from "@/lib/page-config";

interface DesignerPhoto {
  id: string;
  original_filename: string;
  thumb_url: string | null;
  is_cover: boolean;
}

export function EventPageDesigner({
  eventId,
  title,
  description,
  eventDate,
  studioName,
  allowBrowse,
  allowFaceSearch,
  directUrl,
  photos,
  initialConfig,
  onSaved,
}: {
  eventId: string;
  title: string;
  description: string;
  eventDate: string;
  studioName: string;
  allowBrowse: boolean;
  allowFaceSearch: boolean;
  directUrl: string;
  photos: DesignerPhoto[];
  initialConfig?: EventPageConfig | null;
  onSaved: (nextConfig: EventPageConfig) => void;
}) {
  const [config, setConfig] = useState<EventPageConfig>(() => normalizePageConfig(initialConfig));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [previewMode, setPreviewMode] = useState<"mobile" | "desktop">("mobile");

  const palette = useMemo(() => resolveThemePalette(config), [config]);
  const coverPhoto = photos.find((p) => p.is_cover) ?? photos[0] ?? null;

  const selectedFeatured = useMemo(() => {
    const ids = config.featured_photo_ids ?? [];
    const byId = new Map(photos.map((p) => [p.id, p]));
    return ids.map((id) => byId.get(id)).filter((p): p is DesignerPhoto => Boolean(p));
  }, [config.featured_photo_ids, photos]);

  const sandboxSrcDoc = useMemo(() => {
    if (!config.custom_html_enabled || !config.custom_html?.trim()) return "";
    return buildSandboxedHtmlDoc({
      html: config.custom_html,
      css: config.custom_css,
      palette,
      fontStyle: config.font_style,
      vars: {
        title,
        date: eventDate,
        studio: studioName || "Everframe",
        location: config.location || "",
        tagline: config.tagline || "",
        description: config.welcome_note || description || "",
        cover_url: coverPhoto?.thumb_url || "",
      },
    });
  }, [
    config.custom_html_enabled,
    config.custom_html,
    config.custom_css,
    config.font_style,
    config.location,
    config.tagline,
    config.welcome_note,
    palette,
    title,
    eventDate,
    studioName,
    description,
    coverPhoto?.thumb_url,
  ]);

  function toggleFeatured(photoId: string) {
    setConfig((prev) => {
      const cur = prev.featured_photo_ids ?? [];
      if (cur.includes(photoId)) {
        return { ...prev, featured_photo_ids: cur.filter((id) => id !== photoId) };
      }
      if (cur.length >= 6) return prev;
      return { ...prev, featured_photo_ids: [...cur, photoId] };
    });
  }

  async function handleSave() {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch(`/api/events/${eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page_config: config }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save design");
      onSaved(config);
      setMsg("Guest page design saved.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed to save design");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Controls */}
      <div className="space-y-5 lg:col-span-7">
        {/* Theme & Layout */}
        <div className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold">
              <Palette className="h-4 w-4 text-[#0e4332]" />
              Theme &amp; layout
            </h2>
            <div className="flex rounded-lg border border-[#d7d2c4] bg-[#f4f1e8] p-0.5 text-xs">
              {(["sans", "serif"] as EventFontStyle[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setConfig({ ...config, font_style: f })}
                  className={`rounded-md px-2.5 py-1 font-medium capitalize transition ${
                    config.font_style === f
                      ? "bg-[#0e4332] text-white"
                      : "text-[#5d6058] hover:text-[#1a1d1b]"
                  }`}
                >
                  {f === "sans" ? "Modern Sans" : "Editorial Serif"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
            {(["classic", "editorial", "midnight", "sunset"] as const).map((id) => {
              const t = THEME_PRESETS[id];
              const active = config.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setConfig({ ...config, theme: id })}
                  className={`rounded-xl border p-2.5 text-left transition ${
                    active ? "border-[#0e4332] ring-1 ring-[#0e4332]" : "border-[#d7d2c4]"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: t.bg }}
                    />
                    <span
                      className="h-4 w-4 rounded-full border border-black/15"
                      style={{ backgroundColor: t.accent }}
                    />
                  </div>
                  <p className="mt-2 truncate text-xs font-medium text-[#1a1d1b]">{t.label}</p>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                setConfig({
                  ...config,
                  theme: "custom",
                  bg_color: config.bg_color || "#f4f1e8",
                  card_color: config.card_color || "#fbf9f3",
                  accent_color: config.accent_color || "#0e4332",
                  text_color: config.text_color || "#1a1d1b",
                })
              }
              className={`rounded-xl border p-2.5 text-left transition ${
                config.theme === "custom"
                  ? "border-[#0e4332] ring-1 ring-[#0e4332]"
                  : "border-[#d7d2c4]"
              }`}
            >
              <Sparkles className="h-4 w-4 text-[#b68436]" />
              <p className="mt-2 text-xs font-medium text-[#1a1d1b]">Custom</p>
            </button>
          </div>

          {config.theme === "custom" && (
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-[#f4f1e8] p-3 sm:grid-cols-4">
              {[
                { key: "bg_color" as const, label: "Background", def: "#f4f1e8" },
                { key: "card_color" as const, label: "Card", def: "#fbf9f3" },
                { key: "accent_color" as const, label: "Accent", def: "#0e4332" },
                { key: "text_color" as const, label: "Text", def: "#1a1d1b" },
              ].map((c) => (
                <label key={c.key} className="flex items-center gap-2 text-xs">
                  <input
                    type="color"
                    value={config[c.key] || c.def}
                    onChange={(e) => setConfig({ ...config, [c.key]: e.target.value })}
                    className="h-7 w-9 cursor-pointer rounded border border-[#d7d2c4] bg-transparent"
                  />
                  <span className="text-[#5d6058]">{c.label}</span>
                </label>
              ))}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-medium text-[#5d6058]">Layout style</p>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { id: "centered", label: "Centered Card" },
                  { id: "hero_banner", label: "Hero Banner" },
                  { id: "editorial_split", label: "Editorial Split" },
                ] as { id: EventLayoutId; label: string }[]
              ).map((l) => (
                <button
                  key={l.id}
                  type="button"
                  onClick={() => setConfig({ ...config, layout: l.id })}
                  className={`rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    config.layout === l.id
                      ? "border-[#0e4332] bg-[#e7efe9] text-[#0e4332]"
                      : "border-[#d7d2c4] bg-[#f4f1e8]/60 text-[#5d6058] hover:text-[#1a1d1b]"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Copy & Labels */}
        <div className="space-y-3.5 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 sm:p-6">
          <h2 className="text-base font-semibold">Event story &amp; labels</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                Tagline / Hashtag (optional)
              </label>
              <input
                type="text"
                value={config.tagline ?? ""}
                onChange={(e) => setConfig({ ...config, tagline: e.target.value })}
                placeholder="Class of 2026 · #Farewell"
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm outline-none focus:border-[#0e4332]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                Venue / Location (optional)
              </label>
              <input
                type="text"
                value={config.location ?? ""}
                onChange={(e) => setConfig({ ...config, location: e.target.value })}
                placeholder="Main Auditorium, Hyderabad"
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm outline-none focus:border-[#0e4332]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#5d6058]">
              Welcome message (overrides default description on landing)
            </label>
            <textarea
              rows={2}
              value={config.welcome_note ?? ""}
              onChange={(e) => setConfig({ ...config, welcome_note: e.target.value })}
              placeholder="Welcome! Scan your selfie to jump straight to your moments."
              className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm outline-none focus:border-[#0e4332]"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                Selfie button label
              </label>
              <input
                type="text"
                value={config.cta_face_label ?? ""}
                onChange={(e) => setConfig({ ...config, cta_face_label: e.target.value })}
                placeholder="Find my photos"
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm outline-none focus:border-[#0e4332]"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                Gallery button label
              </label>
              <input
                type="text"
                value={config.cta_browse_label ?? ""}
                onChange={(e) => setConfig({ ...config, cta_browse_label: e.target.value })}
                placeholder="View all photos"
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm outline-none focus:border-[#0e4332]"
              />
            </div>
          </div>
        </div>

        {/* Featured Photos Strip */}
        <div className="space-y-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 text-base font-semibold">
              <ImageIcon className="h-4 w-4 text-[#0e4332]" />
              Featured landing photos ({(config.featured_photo_ids ?? []).length}/6)
            </h2>
            <span className="text-[11px] text-[#5d6058]">
              Star a photo in Gallery to set the Cover
            </span>
          </div>

          {!allowBrowse && (
            <p className="rounded-xl border border-[#b68436]/30 bg-[#f5ecd8] px-3 py-2 text-xs text-[#6e4d18]">
              Note: &ldquo;View all photos&rdquo; is currently off for privacy, so featured landing
              photos stay hidden until browsing is enabled in Settings.
            </p>
          )}

          {photos.length === 0 ? (
            <p className="text-xs text-[#5d6058]">
              Upload photos in Gallery &amp; Upload first to pin highlights here.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
              {photos.slice(0, 24).map((p) => {
                const picked = (config.featured_photo_ids ?? []).includes(p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleFeatured(p.id)}
                    className={`relative aspect-square overflow-hidden rounded-xl border transition ${
                      picked
                        ? "border-[#0e4332] ring-2 ring-[#0e4332]"
                        : "border-[#d7d2c4] opacity-80 hover:opacity-100"
                    }`}
                  >
                    {p.thumb_url && (
                      <img
                        src={p.thumb_url}
                        alt={p.original_filename}
                        className="h-full w-full object-cover"
                      />
                    )}
                    {picked && (
                      <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#0e4332] text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Custom HTML & CSS */}
        <div className="space-y-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="inline-flex items-center gap-2 text-base font-semibold">
                <Code2 className="h-4 w-4 text-[#0e4332]" />
                Custom HTML &amp; CSS
              </h2>
              <p className="mt-0.5 text-xs text-[#5d6058]">
                Runs inside an isolated sandbox above the action buttons (scripts disabled).
              </p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(config.custom_html_enabled)}
              onChange={(e) => setConfig({ ...config, custom_html_enabled: e.target.checked })}
              className="h-4 w-4 accent-[#0e4332]"
            />
          </div>

          {config.custom_html_enabled && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-medium text-[#5d6058]">Starter templates:</span>
                {STARTER_HTML_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        custom_html: tpl.html,
                        custom_css: tpl.css,
                      })
                    }
                    className="rounded-lg border border-[#d7d2c4] bg-[#f4f1e8] px-2.5 py-1 text-xs font-medium text-[#0e4332] hover:bg-[#ebe6d9]"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-[#5d6058]">
                Variables:{" "}
                <code className="font-mono text-[#0e4332]">
                  {"{{title}} {{date}} {{studio}} {{location}} {{tagline}} {{description}} {{cover_url}}"}
                </code>
              </p>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5d6058]">HTML</label>
                <textarea
                  rows={6}
                  value={config.custom_html ?? ""}
                  onChange={(e) => setConfig({ ...config, custom_html: e.target.value })}
                  placeholder="<div class='card'><h1>{{title}}</h1></div>"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 font-mono text-xs outline-none focus:border-[#0e4332]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#5d6058]">CSS</label>
                <textarea
                  rows={5}
                  value={config.custom_css ?? ""}
                  onChange={(e) => setConfig({ ...config, custom_css: e.target.value })}
                  placeholder=".card { padding: 24px; border-radius: 16px; }"
                  className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 font-mono text-xs outline-none focus:border-[#0e4332]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Save Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] px-5 py-4">
          <div className="text-xs font-medium text-[#0e4332]">{msg || "Ready to publish changes"}</div>
          <div className="flex items-center gap-2">
            <a
              href={directUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d7d2c4] px-3.5 py-2 text-xs font-medium text-[#1a1d1b] hover:bg-[#ebe6d9]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open guest page
            </a>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0a3326] disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Save design
            </button>
          </div>
        </div>
      </div>

      {/* Right: Live Preview */}
      <div className="lg:col-span-5">
        <div className="sticky top-6 space-y-3 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#5d6058]">
              Live preview
            </span>
            <div className="flex rounded-lg border border-[#d7d2c4] bg-[#f4f1e8] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPreviewMode("mobile")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  previewMode === "mobile" ? "bg-[#0e4332] text-white" : "text-[#5d6058]"
                }`}
              >
                <Smartphone className="h-3 w-3" />
                Mobile
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("desktop")}
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
                  previewMode === "desktop" ? "bg-[#0e4332] text-white" : "text-[#5d6058]"
                }`}
              >
                <Monitor className="h-3 w-3" />
                Desktop
              </button>
            </div>
          </div>

          <div
            className={`mx-auto overflow-hidden rounded-2xl border p-5 transition-all ${
              previewMode === "mobile" ? "max-w-[340px]" : "w-full"
            } ${config.font_style === "serif" ? "font-serif" : "font-sans"}`}
            style={{
              backgroundColor: palette.bg,
              color: palette.text,
              borderColor: palette.border,
            }}
          >
            {config.custom_html_enabled && sandboxSrcDoc ? (
              <iframe
                title="Custom HTML Preview"
                sandbox=""
                srcDoc={sandboxSrcDoc}
                className="mb-4 min-h-[210px] w-full rounded-xl border-0 bg-transparent"
              />
            ) : (
              <div className="space-y-3 text-center">
                <p
                  className="text-[10px] font-semibold uppercase tracking-[0.2em]"
                  style={{ color: palette.muted }}
                >
                  {studioName || "Everframe"}
                </p>

                {config.tagline && (
                  <span
                    className="inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: palette.pillBg, color: palette.pillText }}
                  >
                    {config.tagline}
                  </span>
                )}

                {coverPhoto?.thumb_url && (
                  <div
                    className={`overflow-hidden border ${
                      config.layout === "hero_banner" ? "aspect-[16/9] rounded-xl" : "aspect-[4/3] rounded-2xl"
                    }`}
                    style={{ borderColor: palette.border }}
                  >
                    <img
                      src={coverPhoto.thumb_url}
                      alt={title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}

                <h3 className="text-xl font-bold tracking-tight">{title}</h3>
                <p className="text-xs" style={{ color: palette.muted }}>
                  {eventDate}
                  {config.location ? ` · ${config.location}` : ""}
                </p>

                {(config.welcome_note || description) && (
                  <p className="text-xs leading-relaxed" style={{ color: palette.muted }}>
                    {config.welcome_note || description}
                  </p>
                )}

                {allowBrowse && selectedFeatured.length > 0 && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1">
                    {selectedFeatured.map((p) => (
                      <div key={p.id} className="aspect-square overflow-hidden rounded-lg">
                        {p.thumb_url && (
                          <img src={p.thumb_url} alt="" className="h-full w-full object-cover" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mt-5 space-y-2">
              {allowFaceSearch && (
                <div
                  className="flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  <ScanFace className="h-4 w-4" />
                  {config.cta_face_label || "Find my photos"}
                </div>
              )}
              {allowBrowse && (
                <div
                  className="rounded-xl border px-4 py-2.5 text-center text-xs font-semibold"
                  style={{
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    color: palette.text,
                  }}
                >
                  {config.cta_browse_label || "View all photos"}
                </div>
              )}
              {config.location && config.custom_html_enabled && (
                <p className="flex items-center justify-center gap-1 pt-1 text-[10px]" style={{ color: palette.muted }}>
                  <MapPin className="h-3 w-3" />
                  {config.location}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
