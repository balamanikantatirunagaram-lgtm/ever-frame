export type EventThemeId = "classic" | "editorial" | "midnight" | "sunset" | "custom";
export type EventLayoutId = "centered" | "hero_banner" | "editorial_split";
export type EventFontStyle = "sans" | "serif";

export interface EventPageConfig {
  theme: EventThemeId;
  layout: EventLayoutId;
  font_style: EventFontStyle;
  bg_color?: string;
  card_color?: string;
  accent_color?: string;
  text_color?: string;
  tagline?: string;
  location?: string;
  welcome_note?: string;
  cta_face_label?: string;
  cta_browse_label?: string;
  featured_photo_ids?: string[];
  custom_html_enabled?: boolean;
  custom_html?: string;
  custom_css?: string;
  hide_everframe_badge?: boolean;
}

export const DEFAULT_PAGE_CONFIG: EventPageConfig = {
  theme: "classic",
  layout: "centered",
  font_style: "sans",
  tagline: "",
  location: "",
  welcome_note: "",
  cta_face_label: "",
  cta_browse_label: "",
  featured_photo_ids: [],
  custom_html_enabled: false,
  custom_html: "",
  custom_css: "",
  hide_everframe_badge: false,
};

export interface ThemePalette {
  label: string;
  bg: string;
  card: string;
  border: string;
  accent: string;
  accentText: string;
  text: string;
  muted: string;
  pillBg: string;
  pillText: string;
}

export const THEME_PRESETS: Record<Exclude<EventThemeId, "custom">, ThemePalette> = {
  classic: {
    label: "Everframe Classic",
    bg: "#f4f1e8",
    card: "#fbf9f3",
    border: "#d7d2c4",
    accent: "#0e4332",
    accentText: "#ffffff",
    text: "#1a1d1b",
    muted: "#5d6058",
    pillBg: "#e7efe9",
    pillText: "#0e4332",
  },
  editorial: {
    label: "Editorial Ivory",
    bg: "#ffffff",
    card: "#faf9f6",
    border: "#e5e2dc",
    accent: "#161614",
    accentText: "#ffffff",
    text: "#161614",
    muted: "#6b6963",
    pillBg: "#f2efe9",
    pillText: "#161614",
  },
  midnight: {
    label: "Midnight Gold",
    bg: "#121413",
    card: "#1b1f1d",
    border: "#2e3531",
    accent: "#d4af6a",
    accentText: "#121413",
    text: "#f4f1e8",
    muted: "#b0aba0",
    pillBg: "#262b28",
    pillText: "#e8d5ab",
  },
  sunset: {
    label: "Warm Terracotta",
    bg: "#fbf3ef",
    card: "#fffaf7",
    border: "#ead6cc",
    accent: "#8f3b2e",
    accentText: "#ffffff",
    text: "#241916",
    muted: "#745952",
    pillBg: "#f6e3da",
    pillText: "#8f3b2e",
  },
};

export function normalizePageConfig(raw: unknown): EventPageConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PAGE_CONFIG };
  const r = raw as Partial<EventPageConfig>;
  return {
    theme:
      r.theme === "editorial" ||
      r.theme === "midnight" ||
      r.theme === "sunset" ||
      r.theme === "custom"
        ? r.theme
        : "classic",
    layout:
      r.layout === "hero_banner" || r.layout === "editorial_split" ? r.layout : "centered",
    font_style: r.font_style === "serif" ? "serif" : "sans",
    bg_color: r.bg_color || "",
    card_color: r.card_color || "",
    accent_color: r.accent_color || "",
    text_color: r.text_color || "",
    tagline: r.tagline || "",
    location: r.location || "",
    welcome_note: r.welcome_note || "",
    cta_face_label: r.cta_face_label || "",
    cta_browse_label: r.cta_browse_label || "",
    featured_photo_ids: Array.isArray(r.featured_photo_ids)
      ? r.featured_photo_ids.slice(0, 6)
      : [],
    custom_html_enabled: Boolean(r.custom_html_enabled),
    custom_html: r.custom_html || "",
    custom_css: r.custom_css || "",
    hide_everframe_badge: Boolean(r.hide_everframe_badge),
  };
}

function contrastTextForHex(hex: string): string {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return "#ffffff";
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  // Relative luminance check (WCAG threshold)
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#161614" : "#ffffff";
}

export function resolveThemePalette(config: EventPageConfig): ThemePalette {
  if (config.theme !== "custom") {
    return THEME_PRESETS[config.theme] ?? THEME_PRESETS.classic;
  }
  const bg = config.bg_color || "#f4f1e8";
  const card = config.card_color || "#fbf9f3";
  const accent = config.accent_color || "#0e4332";
  const text = config.text_color || "#1a1d1b";
  return {
    label: "Custom",
    bg,
    card,
    border: `${text}22`,
    accent,
    accentText: contrastTextForHex(accent),
    text,
    muted: `${text}b3`,
    pillBg: `${accent}20`,
    pillText: accent,
  };
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds an isolated HTML document for `<iframe sandbox="" srcDoc={...}>`.
 * No scripts are permitted by the sandbox attribute; template variables are HTML-escaped.
 */
export function buildSandboxedHtmlDoc(params: {
  html: string;
  css?: string;
  palette: ThemePalette;
  fontStyle: EventFontStyle;
  vars: {
    title: string;
    date: string;
    studio: string;
    location: string;
    tagline: string;
    description: string;
    cover_url: string;
  };
}): string {
  const safeVars: Record<string, string> = {
    title: escapeHtml(params.vars.title),
    date: escapeHtml(params.vars.date),
    studio: escapeHtml(params.vars.studio),
    location: escapeHtml(params.vars.location),
    tagline: escapeHtml(params.vars.tagline),
    description: escapeHtml(params.vars.description),
    cover_url: escapeHtml(params.vars.cover_url),
    accent_color: escapeHtml(params.palette.accent),
    bg_color: escapeHtml(params.palette.bg),
    text_color: escapeHtml(params.palette.text),
  };

  const renderedHtml = params.html.replace(
    /\{\{\s*(title|date|studio|location|tagline|description|cover_url|accent_color|bg_color|text_color)\s*\}\}/g,
    (_, key: string) => safeVars[key] ?? "",
  );

  const fontFamily =
    params.fontStyle === "serif"
      ? 'Georgia, "Times New Roman", serif'
      : 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: ${params.palette.text};
    font-family: ${fontFamily};
    line-height: 1.5;
  }
  img { max-width: 100%; height: auto; display: block; }
  ${params.css || ""}
</style>
</head>
<body>${renderedHtml}</body>
</html>`;
}

export const STARTER_HTML_TEMPLATES: {
  id: string;
  label: string;
  html: string;
  css: string;
}[] = [
  {
    id: "invitation",
    label: "Celebration Card",
    html: `<div class="card">
  <p class="eyebrow">{{studio}} presents</p>
  <h1>{{title}}</h1>
  <p class="meta">{{date}} · {{location}}</p>
  <p class="note">Thank you for celebrating with us. Tap below to find your portraits or browse the highlights.</p>
</div>`,
    css: `.card {
  border: 1px solid rgba(0,0,0,0.12);
  border-radius: 20px;
  padding: 28px 22px;
  text-align: center;
  background: rgba(255,255,255,0.6);
}
.eyebrow {
  margin: 0;
  font-size: 11px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  opacity: 0.7;
}
h1 { margin: 10px 0 6px; font-size: 28px; line-height: 1.15; }
.meta { margin: 0; font-size: 13px; opacity: 0.75; }
.note { margin: 14px auto 0; max-width: 380px; font-size: 14px; opacity: 0.85; }`,
  },
  {
    id: "farewell",
    label: "School / Campus Banner",
    html: `<div class="banner">
  <span class="pill">{{tagline}}</span>
  <h1>{{title}}</h1>
  <p class="sub">Captured by {{studio}} · {{date}}</p>
  <div class="highlights">
    <div><strong>Venue</strong><span>{{location}}</span></div>
    <div><strong>Gallery</strong><span>Instant Selfie Search</span></div>
  </div>
</div>`,
    css: `.banner {
  border-radius: 20px;
  padding: 26px 22px;
  background: linear-gradient(135deg, #0e4332, #185c45);
  color: #f4f1e8;
  text-align: center;
}
.pill {
  display: inline-block;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(255,255,255,0.14);
  font-size: 11px;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
h1 { margin: 12px 0 4px; font-size: 28px; }
.sub { margin: 0; font-size: 13px; opacity: 0.85; }
.highlights {
  margin-top: 18px;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  text-align: left;
}
.highlights > div {
  background: rgba(255,255,255,0.08);
  padding: 10px 12px;
  border-radius: 12px;
  font-size: 12px;
}
.highlights strong { display: block; font-size: 10px; text-transform: uppercase; opacity: 0.7; }`,
  },
];
