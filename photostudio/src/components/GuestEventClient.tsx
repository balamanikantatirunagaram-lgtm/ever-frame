"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  Grid,
  Loader2,
  Lock,
  MapPin,
  ScanFace,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  type EventPageConfig,
  buildSandboxedHtmlDoc,
  normalizePageConfig,
  resolveThemePalette,
} from "@/lib/page-config";

interface GuestEventInfo {
  id: string;
  slug: string;
  title: string;
  description: string;
  event_date: string;
  studio_name: string;
  access_mode: "unlisted" | "private_code";
  allow_browse: boolean;
  allow_face_search: boolean;
  allow_downloads: boolean;
  watermark_previews: boolean;
  cover_url: string | null;
  page_config?: EventPageConfig;
  featured_photos?: { id: string; thumb_url: string }[];
}

interface GuestPhoto {
  id: string;
  width: number | null;
  height: number | null;
  thumb_url: string | null;
  preview_url: string | null;
}

export function GuestEventClient({
  event,
  initiallyUnlocked,
}: {
  event: GuestEventInfo;
  initiallyUnlocked: boolean;
}) {
  const [unlocked, setUnlocked] = useState(initiallyUnlocked);
  const [code, setCode] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const [view, setView] = useState<"home" | "gallery" | "selfie">("home");
  const [photos, setPhotos] = useState<GuestPhoto[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingPhotos, setLoadingPhotos] = useState(false);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [lightboxList, setLightboxList] = useState<GuestPhoto[]>([]);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);

  const [reportMsg, setReportMsg] = useState("");
  const [consent, setConsent] = useState(false);
  const [selfieStatus, setSelfieStatus] = useState("");
  const [selfieMatches, setSelfieMatches] = useState<GuestPhoto[]>([]);
  const [selfieLoading, setSelfieLoading] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const pageConfig = useMemo(() => normalizePageConfig(event.page_config), [event.page_config]);
  const palette = useMemo(() => resolveThemePalette(pageConfig), [pageConfig]);
  const featuredPhotos = event.featured_photos ?? [];
  const welcomeText = pageConfig.welcome_note || event.description;

  const customSrcDoc = useMemo(() => {
    if (!pageConfig.custom_html_enabled || !pageConfig.custom_html?.trim()) return "";
    return buildSandboxedHtmlDoc({
      html: pageConfig.custom_html,
      css: pageConfig.custom_css,
      palette,
      fontStyle: pageConfig.font_style,
      vars: {
        title: event.title,
        date: event.event_date,
        studio: event.studio_name || "Everframe",
        location: pageConfig.location || "",
        tagline: pageConfig.tagline || "",
        description: welcomeText || "",
        cover_url: event.cover_url || "",
      },
    });
  }, [
    pageConfig.custom_html_enabled,
    pageConfig.custom_html,
    pageConfig.custom_css,
    pageConfig.font_style,
    pageConfig.location,
    pageConfig.tagline,
    palette,
    event.title,
    event.event_date,
    event.studio_name,
    event.cover_url,
    welcomeText,
  ]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setUnlocking(true);
    setUnlockError("");
    try {
      const res = await fetch(`/api/guest/${event.slug}/access`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ access_code: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Incorrect code");
      setUnlocked(true);
    } catch (err) {
      setUnlockError(err instanceof Error ? err.message : "Could not unlock event");
    } finally {
      setUnlocking(false);
    }
  }

  async function fetchPhotos(cursor?: string) {
    setLoadingPhotos(true);
    try {
      const url = `/api/guest/${event.slug}/photos${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ""}`;
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) {
        setPhotos((prev) => (cursor ? [...prev, ...(data.photos ?? [])] : (data.photos ?? [])));
        setNextCursor(data.next_cursor ?? null);
      }
    } finally {
      setLoadingPhotos(false);
    }
  }

  function openGallery() {
    setView("gallery");
    if (photos.length === 0) fetchPhotos();
  }

  // Soft polling for newly arrived Drive/direct photos while browsing gallery
  useEffect(() => {
    if (view !== "gallery" || !unlocked || !event.allow_browse) return;
    const timer = setInterval(() => {
      fetch(`/api/guest/${event.slug}/photos?limit=24`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data?.photos) return;
          setPhotos((prev) => {
            const seen = new Set(prev.map((p) => p.id));
            const incoming = (data.photos as GuestPhoto[]).filter((p) => !seen.has(p.id));
            return incoming.length > 0 ? [...incoming, ...prev] : prev;
          });
        })
        .catch(() => undefined);
    }, 20000);
    return () => clearInterval(timer);
  }, [view, unlocked, event.allow_browse, event.slug]);

  async function handleDownload(photoId: string) {
    setDownloadingId(photoId);
    try {
      const res = await fetch(`/api/guest/${event.slug}/photos/${photoId}/download`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && data.download_url) {
        window.open(data.download_url, "_blank", "noopener,noreferrer");
      }
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDownloadAllMatches() {
    if (selfieMatches.length === 0 || downloadingAll) return;
    setDownloadingAll(true);
    try {
      const batch = selfieMatches.slice(0, 25);
      for (const photo of batch) {
        const res = await fetch(`/api/guest/${event.slug}/photos/${photo.id}/download`, {
          method: "POST",
        });
        const data = await res.json();
        if (res.ok && data.download_url) {
          const link = document.createElement("a");
          link.href = data.download_url;
          link.rel = "noopener noreferrer";
          link.target = "_blank";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          await new Promise((r) => setTimeout(r, 450));
        }
      }
      if (selfieMatches.length > 25) {
        setSelfieStatus("Started downloading first 25 matches (browser batch limit). Tap individual photos for the rest.");
      }
    } finally {
      setDownloadingAll(false);
    }
  }

  async function handleReport(photoId: string) {
    setReportMsg("");
    const res = await fetch(`/api/guest/${event.slug}/report`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ photo_id: photoId, request_type: "removal_request" }),
    });
    if (res.ok) setReportMsg("Removal request sent to the photographer.");
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  }

  useEffect(() => {
    return () => stopCamera();
  }, []);

  // Attach MediaStream only after <video> mounts when cameraActive flips true
  useEffect(() => {
    if (!cameraActive || !videoRef.current || !streamRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    video.play().catch(() => {
      setCameraError("Browser blocked live video preview. Click Upload selfie instead.");
    });
  }, [cameraActive]);

  async function startCamera() {
    setCameraError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera API requires HTTPS or http://localhost. Please open this page on localhost or upload a selfie photo below.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
    } catch {
      setCameraError("Camera access was denied or unavailable. You can upload a selfie photo below instead.");
    }
  }

  async function submitSelfieFile(file: File) {
    if (!consent) {
      setSelfieStatus("Please check the consent box first.");
      return;
    }
    setSelfieLoading(true);
    setSelfieStatus("Loading face scanner on this device (first time may take a few seconds)…");
    setSelfieMatches([]);
    try {
      // The selfie is embedded here, in the browser. Only the 512 numbers leave
      // the phone; the photo itself is never uploaded.
      const { loadFaceEngine, embedSelfie, FaceQueryError, EMBEDDING_MODEL_VERSION } = await import(
        "@/lib/face-embed-client"
      );
      let embedding: number[];
      try {
        const engine = await loadFaceEngine();
        setSelfieStatus("Reading your selfie on this device…");
        const face = await embedSelfie(engine, file);
        embedding = face.embedding;
      } catch (err) {
        if (err instanceof FaceQueryError) {
          setSelfieStatus(err.message);
          return;
        }
        throw err;
      }
      setSelfieStatus("Searching this event…");
      const res = await fetch(`/api/guest/${event.slug}/search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consent: true,
          embedding,
          model_version: EMBEDDING_MODEL_VERSION,
        }),
      });
      const data = await res.json();
      setSelfieStatus(data.message || data.error || "Unable to complete search.");
      if (Array.isArray(data.matches) && data.matches.length > 0) {
        setSelfieMatches(data.matches);
      }
    } catch (err) {
      const detail = err instanceof Error ? err.message : "";
      setSelfieStatus(
        detail
          ? `Could not run selfie search on this device (${detail.slice(0, 120)}). Please try again or browse all photos.`
          : "Could not run selfie search on this device. Please try again or browse all photos.",
      );
    } finally {
      setSelfieLoading(false);
    }
  }

  async function captureAndSearch() {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth) {
      setCameraError("Camera is still warming up—wait a second and try again.");
      return;
    }
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      stopCamera();
      await submitSelfieFile(new File([blob], "selfie.jpg", { type: "image/jpeg" }));
    }, "image/jpeg", 0.92);
  }

  // Locked private event screen (themed with event palette)
  if (!unlocked) {
    return (
      <div
        className={`flex min-h-screen items-center justify-center px-4 py-12 ${
          pageConfig.font_style === "serif" ? "font-serif" : "font-sans"
        }`}
        style={{ backgroundColor: palette.bg, color: palette.text }}
      >
        <div
          className="w-full max-w-sm rounded-3xl border p-8 text-center shadow-sm"
          style={{ backgroundColor: palette.card, borderColor: palette.border }}
        >
          <div
            className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ backgroundColor: palette.accent, color: palette.accentText }}
          >
            <Lock className="h-5 w-5" />
          </div>
          <p
            className="mt-4 text-xs font-medium uppercase tracking-widest"
            style={{ color: palette.muted }}
          >
            {event.studio_name || "Everframe"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{event.title}</h1>
          <p className="mt-2 text-sm" style={{ color: palette.muted }}>
            Enter the event access code to continue.
          </p>

          {unlockError && (
            <div className="mt-4 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-400">
              {unlockError}
            </div>
          )}

          <form onSubmit={handleUnlock} className="mt-5 space-y-3">
            <input
              type="password"
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Access code"
              className="w-full rounded-xl border px-4 py-3 text-center text-sm tracking-widest outline-none"
              style={{
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.text,
              }}
            />
            <button
              type="submit"
              disabled={unlocking}
              className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition hover:opacity-95 disabled:opacity-60"
              style={{ backgroundColor: palette.accent, color: palette.accentText }}
            >
              {unlocking && <Loader2 className="h-4 w-4 animate-spin" />}
              Unlock gallery
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen ${pageConfig.font_style === "serif" ? "font-serif" : "font-sans"}`}
      style={{ backgroundColor: palette.bg, color: palette.text }}
    >
      {/* Header / Cover Hero */}
      {view === "home" ? (
        <div
          className={`mx-auto flex min-h-screen flex-col justify-between px-5 py-8 ${
            pageConfig.layout === "editorial_split" ? "max-w-4xl" : "max-w-xl"
          }`}
        >
          <div>
            <div className="flex items-center justify-center gap-2.5">
              <img src="/logo.png" alt="Everframe" className="h-7 w-7 rounded-md object-cover" />
              <span
                className="h-4 w-px"
                style={{ backgroundColor: palette.border }}
                aria-hidden="true"
              />
              <p
                className="text-xs font-semibold uppercase tracking-[0.18em]"
                style={{ color: palette.muted }}
              >
                {event.studio_name || "Everframe"}
              </p>
            </div>

            {pageConfig.custom_html_enabled && customSrcDoc ? (
              <div className="mt-6">
                <iframe
                  title={`${event.title} custom section`}
                  sandbox=""
                  srcDoc={customSrcDoc}
                  className="min-h-[240px] w-full rounded-2xl border-0 bg-transparent"
                />
              </div>
            ) : pageConfig.layout === "hero_banner" ? (
              <div className="mt-6 space-y-5">
                {event.cover_url && (
                  <div
                    className="relative aspect-[16/10] overflow-hidden rounded-3xl border shadow-sm"
                    style={{ borderColor: palette.border }}
                  >
                    <img
                      src={event.cover_url}
                      alt={event.title}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                      {pageConfig.tagline && (
                        <span className="mb-2 inline-block rounded-full bg-white/20 px-3 py-0.5 text-[11px] font-semibold backdrop-blur-xs">
                          {pageConfig.tagline}
                        </span>
                      )}
                      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                        {event.title}
                      </h1>
                      <p className="mt-1 text-xs text-white/85">
                        {event.event_date}
                        {pageConfig.location ? ` · ${pageConfig.location}` : ""}
                      </p>
                    </div>
                  </div>
                )}

                {!event.cover_url && (
                  <div className="text-center">
                    {pageConfig.tagline && (
                      <span
                        className="inline-block rounded-full px-3 py-0.5 text-xs font-semibold"
                        style={{ backgroundColor: palette.pillBg, color: palette.pillText }}
                      >
                        {pageConfig.tagline}
                      </span>
                    )}
                    <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                      {event.title}
                    </h1>
                    <p className="mt-1.5 text-sm" style={{ color: palette.muted }}>
                      {event.event_date}
                      {pageConfig.location ? ` · ${pageConfig.location}` : ""}
                    </p>
                  </div>
                )}

                {welcomeText && (
                  <p className="text-center text-sm leading-relaxed" style={{ color: palette.muted }}>
                    {welcomeText}
                  </p>
                )}
              </div>
            ) : pageConfig.layout === "editorial_split" ? (
              <div className="mt-8 grid items-center gap-8 md:grid-cols-12">
                <div className="space-y-3 text-center md:col-span-6 md:text-left">
                  {pageConfig.tagline && (
                    <span
                      className="inline-block rounded-full px-3 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: palette.pillBg, color: palette.pillText }}
                    >
                      {pageConfig.tagline}
                    </span>
                  )}
                  <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{event.title}</h1>
                  <div
                    className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs md:justify-start"
                    style={{ color: palette.muted }}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {event.event_date}
                    </span>
                    {pageConfig.location && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {pageConfig.location}
                      </span>
                    )}
                  </div>
                  {welcomeText && (
                    <p className="pt-1 text-sm leading-relaxed" style={{ color: palette.muted }}>
                      {welcomeText}
                    </p>
                  )}
                </div>

                <div className="md:col-span-6">
                  {event.cover_url ? (
                    <div
                      className="aspect-[4/3] overflow-hidden rounded-3xl border shadow-sm"
                      style={{ borderColor: palette.border }}
                    >
                      <img
                        src={event.cover_url}
                        alt={event.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : featuredPhotos.length > 0 ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      {featuredPhotos.slice(0, 4).map((p) => (
                        <div
                          key={p.id}
                          className="aspect-square overflow-hidden rounded-2xl border"
                          style={{ borderColor: palette.border }}
                        >
                          <img src={p.thumb_url} alt="" className="h-full w-full object-cover" />
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div>
                {event.cover_url && (
                  <div
                    className="mt-5 aspect-[4/3] overflow-hidden rounded-3xl border shadow-sm"
                    style={{ borderColor: palette.border }}
                  >
                    <img
                      src={event.cover_url}
                      alt={event.title}
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
                <div className="mt-6 text-center">
                  {pageConfig.tagline && (
                    <span
                      className="mb-2 inline-block rounded-full px-3 py-0.5 text-xs font-semibold"
                      style={{ backgroundColor: palette.pillBg, color: palette.pillText }}
                    >
                      {pageConfig.tagline}
                    </span>
                  )}
                  <h1 className="text-3xl font-semibold tracking-tight">{event.title}</h1>
                  <p className="mt-1.5 text-sm" style={{ color: palette.muted }}>
                    {event.event_date}
                    {pageConfig.location ? ` · ${pageConfig.location}` : ""}
                  </p>
                  {welcomeText && (
                    <p className="mt-3 text-sm leading-relaxed" style={{ color: palette.muted }}>
                      {welcomeText}
                    </p>
                  )}
                </div>
              </div>
            )}

            {featuredPhotos.length > 0 &&
              !(pageConfig.layout === "editorial_split" && !event.cover_url) && (
                <div className="mt-6 grid grid-cols-3 gap-2">
                  {featuredPhotos.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={openGallery}
                      className="aspect-square overflow-hidden rounded-2xl border transition hover:scale-[1.02]"
                      style={{ borderColor: palette.border }}
                    >
                      <img src={p.thumb_url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}

            <div className="mx-auto mt-8 max-w-md space-y-3">
              {event.allow_face_search && (
                <button
                  type="button"
                  onClick={() => setView("selfie")}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl px-5 py-4 text-base font-medium shadow-sm transition hover:opacity-95"
                  style={{ backgroundColor: palette.accent, color: palette.accentText }}
                >
                  <ScanFace className="h-5 w-5" />
                  {pageConfig.cta_face_label || "Find my photos"}
                </button>
              )}

              {event.allow_browse && (
                <button
                  type="button"
                  onClick={openGallery}
                  className="flex w-full items-center justify-center gap-2.5 rounded-2xl border px-5 py-4 text-base font-medium transition hover:opacity-90"
                  style={
                    event.allow_face_search
                      ? {
                          backgroundColor: palette.card,
                          borderColor: palette.border,
                          color: palette.text,
                        }
                      : {
                          backgroundColor: palette.accent,
                          borderColor: palette.accent,
                          color: palette.accentText,
                        }
                  }
                >
                  <Grid className="h-5 w-5" />
                  {pageConfig.cta_browse_label || "View all photos"}
                </button>
              )}

              {!event.allow_browse && !event.allow_face_search && (
                <div
                  className="rounded-2xl border p-5 text-center text-sm"
                  style={{
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    color: palette.muted,
                  }}
                >
                  This event gallery is not yet open for browsing. Please check back shortly.
                </div>
              )}
            </div>
          </div>

          {!pageConfig.hide_everframe_badge && (
            <p className="mt-10 text-center text-[11px]" style={{ color: palette.muted }}>
              Powered by Everframe · No app installation required
            </p>
          )}
        </div>
      ) : (
        <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <div className="mb-6 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setView("home");
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition hover:opacity-85"
              style={{
                backgroundColor: palette.card,
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              <ChevronLeft className="h-4 w-4" />
              {event.title}
            </button>
            {view === "gallery" && event.allow_face_search && (
              <button
                type="button"
                onClick={() => setView("selfie")}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition hover:opacity-95"
                style={{ backgroundColor: palette.accent, color: palette.accentText }}
              >
                <ScanFace className="h-4 w-4" />
                {pageConfig.cta_face_label || "Find my photos"}
              </button>
            )}
          </div>

          {view === "gallery" && (
            <div className="space-y-6">
              {photos.length === 0 && !loadingPhotos ? (
                <div
                  className="rounded-2xl border py-20 text-center text-sm"
                  style={{
                    backgroundColor: palette.card,
                    borderColor: palette.border,
                    color: palette.muted,
                  }}
                >
                  No photos published yet. Refresh shortly as new images arrive.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {photos.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => {
                        setReportMsg("");
                        setLightboxList(photos);
                        setLightboxIdx(idx);
                      }}
                      className="aspect-[4/3] overflow-hidden rounded-xl border focus:outline-none focus:ring-2"
                      style={{
                        backgroundColor: palette.card,
                        borderColor: palette.border,
                      }}
                    >
                      {photo.thumb_url && (
                        <img
                          src={photo.thumb_url}
                          alt="Event photo"
                          loading="lazy"
                          className="h-full w-full object-cover transition hover:scale-[1.03]"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}

              {loadingPhotos && (
                <div className="flex items-center justify-center py-8 text-sm" style={{ color: palette.muted }}>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading photos…
                </div>
              )}

              {nextCursor && !loadingPhotos && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => fetchPhotos(nextCursor)}
                    className="rounded-xl border px-5 py-2.5 text-sm font-medium transition hover:opacity-85"
                    style={{
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                      color: palette.text,
                    }}
                  >
                    Load more photos
                  </button>
                </div>
              )}
            </div>
          )}

          {view === "selfie" && (
            <div
              className="mx-auto max-w-md space-y-5 rounded-3xl border p-6 sm:p-8"
              style={{
                backgroundColor: palette.card,
                borderColor: palette.border,
                color: palette.text,
              }}
            >
              <div className="flex items-center gap-2 text-xs font-medium" style={{ color: palette.muted }}>
                <ShieldCheck className="h-4 w-4" style={{ color: palette.accent }} />
                Consent-based · Event-only · Temporary search
              </div>
              <h2 className="text-xl font-semibold tracking-tight">Find your photos</h2>
              <p className="text-sm leading-relaxed" style={{ color: palette.muted }}>
                Take a quick selfie to search for likely matches inside <strong>{event.title}</strong> only.
                Your selfie is not saved permanently, not used to identify anyone else, and excluded from analytics and model training.
              </p>

              <label
                className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-xs"
                style={{
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                  color: palette.muted,
                }}
              >
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4"
                  style={{ accentColor: palette.accent }}
                />
                <span>
                  I consent to using my selfie strictly for a temporary search in this event only.{" "}
                  <a
                    href="/biometric-notice"
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline"
                    style={{ color: palette.text }}
                  >
                    Learn more
                  </a>
                </span>
              </label>

              {cameraError && (
                <div
                  className="rounded-xl border px-3 py-2 text-xs"
                  style={{
                    backgroundColor: palette.pillBg,
                    borderColor: palette.border,
                    color: palette.pillText,
                  }}
                >
                  {cameraError}
                </div>
              )}

              {cameraActive ? (
                <div className="space-y-3">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="aspect-square w-full scale-x-[-1] rounded-2xl bg-black object-cover"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-xl border px-4 py-3 text-sm font-medium transition hover:opacity-85"
                      style={{
                        backgroundColor: palette.bg,
                        borderColor: palette.border,
                        color: palette.text,
                      }}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={selfieLoading || !consent}
                      onClick={captureAndSearch}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition hover:opacity-95 disabled:opacity-50"
                      style={{ backgroundColor: palette.accent, color: palette.accentText }}
                    >
                      <Camera className="h-4 w-4" />
                      Capture &amp; search
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition hover:opacity-95"
                    style={{ backgroundColor: palette.accent, color: palette.accentText }}
                  >
                    <Camera className="h-4 w-4" />
                    Open front camera
                  </button>
                  <label
                    className="flex w-full cursor-pointer items-center justify-center rounded-xl border px-4 py-3 text-sm font-medium transition hover:opacity-85"
                    style={{
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                      color: palette.text,
                    }}
                  >
                    Upload selfie instead
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      capture="user"
                      className="sr-only"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) submitSelfieFile(file);
                      }}
                    />
                  </label>
                </div>
              )}

              {selfieLoading && (
                <div className="flex items-center justify-center gap-2 text-xs" style={{ color: palette.muted }}>
                  <Loader2 className="h-4 w-4 animate-spin" /> Processing temporary selfie…
                </div>
              )}

              {selfieStatus && (
                <div
                  className="rounded-xl border p-3.5 text-xs leading-relaxed"
                  style={{
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.muted,
                  }}
                >
                  {selfieStatus}
                </div>
              )}

              {selfieMatches.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold" style={{ color: palette.text }}>
                      Likely matches ({selfieMatches.length})
                    </p>
                    {event.allow_downloads && selfieMatches.length > 1 && (
                      <button
                        type="button"
                        disabled={downloadingAll}
                        onClick={handleDownloadAllMatches}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium transition hover:opacity-95 disabled:opacity-50"
                        style={{ backgroundColor: palette.accent, color: palette.accentText }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {downloadingAll ? "Downloading…" : "Download all"}
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {selfieMatches.map((photo, idx) => (
                      <button
                        key={photo.id}
                        type="button"
                        onClick={() => {
                          setReportMsg("");
                          setLightboxList(selfieMatches);
                          setLightboxIdx(idx);
                        }}
                        className="aspect-[4/3] overflow-hidden rounded-xl border focus:outline-none focus:ring-2"
                        style={{
                          backgroundColor: palette.bg,
                          borderColor: palette.border,
                        }}
                      >
                        {photo.thumb_url && (
                          <img
                            src={photo.thumb_url}
                            alt="Matched event photo"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {event.allow_browse && (
                <button
                  type="button"
                  onClick={() => {
                    stopCamera();
                    openGallery();
                  }}
                  className="w-full text-center text-xs font-medium underline-offset-2 hover:underline"
                  style={{ color: palette.muted }}
                >
                  Decline &amp; browse all photos instead
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Lightbox */}
      {lightboxIdx !== null && lightboxList[lightboxIdx] && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-xs text-white/70">
              {lightboxIdx + 1} / {lightboxList.length}
            </span>
            <div className="flex items-center gap-2">
              {event.allow_downloads && (
                <button
                  type="button"
                  disabled={downloadingId === lightboxList[lightboxIdx].id}
                  onClick={() => handleDownload(lightboxList[lightboxIdx].id)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-medium hover:bg-white/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
              )}
              <button
                type="button"
                onClick={() => handleReport(lightboxList[lightboxIdx].id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs hover:bg-white/20"
              >
                <Flag className="h-3.5 w-3.5" />
                Request removal
              </button>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Close preview"
                className="rounded-lg bg-white/10 p-1.5 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {reportMsg && (
            <div className="bg-emerald-900/70 px-4 py-2 text-center text-xs text-emerald-100">
              {reportMsg}
            </div>
          )}

          <div className="relative flex flex-1 items-center justify-center overflow-hidden p-4">
            <button
              type="button"
              disabled={lightboxIdx === 0}
              onClick={() => setLightboxIdx((i) => (i !== null && i > 0 ? i - 1 : i))}
              aria-label="Previous photo"
              className="absolute left-3 rounded-full bg-white/10 p-2.5 hover:bg-white/20 disabled:opacity-30"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <img
              src={lightboxList[lightboxIdx].preview_url || lightboxList[lightboxIdx].thumb_url || ""}
              alt="Event photo preview"
              className="max-h-full max-w-full rounded-lg object-contain"
            />

            <button
              type="button"
              disabled={lightboxIdx >= lightboxList.length - 1}
              onClick={() =>
                setLightboxIdx((i) => (i !== null && i < lightboxList.length - 1 ? i + 1 : i))
              }
              aria-label="Next photo"
              className="absolute right-3 rounded-full bg-white/10 p-2.5 hover:bg-white/20 disabled:opacity-30"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      <footer
        className="border-t px-5 py-5 text-center text-[11px]"
        style={{ borderColor: palette.border, color: palette.muted }}
      >
        Powered by Everframe ·{" "}
        <a href="/privacy" target="_blank" rel="noreferrer" className="underline">
          Privacy
        </a>{" "}
        ·{" "}
        <a href="/biometric-notice" target="_blank" rel="noreferrer" className="underline">
          Biometric notice
        </a>
      </footer>
    </div>
  );
}
