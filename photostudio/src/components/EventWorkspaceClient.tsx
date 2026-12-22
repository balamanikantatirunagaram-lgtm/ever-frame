"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useStudioCache } from "@/components/StudioCacheProvider";
import type { EventAnalyticsSummary } from "@/lib/studio-data";
import {
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Flag,
  FolderSync,
  HardDrive,
  Image as ImageIcon,
  Loader2,
  Palette,
  QrCode,
  RefreshCw,
  Settings,
  Star,
  Trash2,
  Upload,
} from "lucide-react";
import { EventPageDesigner } from "@/components/EventPageDesigner";
import type { EventPageConfig } from "@/lib/page-config";
import { formatBytes } from "@/lib/types";

interface SafeEvent {
  id: string;
  slug: string;
  qr_token: string;
  title: string;
  description: string;
  event_date: string;
  timezone: string;
  studio_name: string;
  status: "draft" | "published" | "unpublished" | "archived";
  access_mode: "unlisted" | "private_code";
  has_access_code: boolean;
  access_version: number;
  allow_browse: boolean;
  allow_face_search: boolean;
  allow_downloads: boolean;
  watermark_previews: boolean;
  watermark_downloads: boolean;
  media_source: "direct" | "drive" | "both";
  retention_days: number;
  page_config?: EventPageConfig | null;
}

interface PhotoItem {
  id: string;
  source: "direct" | "drive";
  original_filename: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  status: string;
  error_message: string | null;
  face_count?: number;
  is_cover: boolean;
  thumb_url: string | null;
  created_at: string;
}

interface DriveConn {
  folder_url: string;
  folder_id: string;
  include_nested_folders: boolean;
  status: string;
  file_count_discovered?: number;
  last_synced_at: string | null;
  last_error: string | null;
}

interface UploadTask {
  localId: string;
  file: File;
  status: "queued" | "hashing" | "uploading" | "processing" | "done" | "duplicate" | "error";
  message?: string;
}

type TabId = "gallery" | "design" | "qr" | "drive" | "requests" | "analytics" | "settings";

interface RemovalReport {
  id: string;
  photo_id: string;
  photo_filename: string;
  photo_thumb_url: string | null;
  photo_status: string;
  request_type: string;
  reason: string;
  contact_email: string;
  status: string;
  created_at: string;
}

async function sha256File(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "gallery", label: "Gallery & Upload", icon: ImageIcon },
  { id: "design", label: "Page Design", icon: Palette },
  { id: "qr", label: "Share & QR", icon: QrCode },
  { id: "drive", label: "Drive & Photos", icon: HardDrive },
  { id: "requests", label: "Requests", icon: Flag },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

export function EventWorkspaceClient({
  initialEvent,
  initialDrive,
  initialPhotos,
  initialAnalytics,
  eventBaseUrl,
  driveOAuthConfigured,
}: {
  initialEvent: SafeEvent;
  initialDrive: DriveConn | null;
  initialPhotos?: PhotoItem[];
  initialAnalytics?: EventAnalyticsSummary | null;
  eventBaseUrl: string;
  driveOAuthConfigured: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const cache = useStudioCache();
  const cachedDetail = cache.getEventDetail(initialEvent.id);
  const initialTab = (searchParams.get("tab") as TabId) || "gallery";

  const [tab, setTab] = useState<TabId>(tabs.some((t) => t.id === initialTab) ? initialTab : "gallery");
  const [event, setEvent] = useState<SafeEvent>(initialEvent);
  const [photos, setPhotos] = useState<PhotoItem[]>(
    () => initialPhotos ?? (cachedDetail?.photos as PhotoItem[] | undefined) ?? [],
  );
  const [photosLoading, setPhotosLoading] = useState(
    () => initialPhotos === undefined && cachedDetail?.photos === undefined,
  );
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [uploads, setUploads] = useState<UploadTask[]>([]);
  const [dragging, setDragging] = useState(false);
  const [indexingFaces, setIndexingFaces] = useState(false);
  const [faceMsg, setFaceMsg] = useState("");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [rotatingQr, setRotatingQr] = useState(false);

  const [driveConn, setDriveConn] = useState<DriveConn | null>(initialDrive);
  const [driveUrl, setDriveUrl] = useState(initialDrive?.folder_url ?? "");
  const [includeNested, setIncludeNested] = useState(initialDrive?.include_nested_folders ?? false);
  const [driveSaving, setDriveSaving] = useState(false);
  const [driveConnecting, setDriveConnecting] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [removeImportedOnDisconnect, setRemoveImportedOnDisconnect] = useState(false);
  const [driveMsg, setDriveMsg] = useState(() => {
    if (searchParams.get("drive") === "connected") {
      return "Google Drive connected and initial backfill completed!";
    }
    const err = searchParams.get("drive_error");
    return err ? `Drive connection error: ${err}` : "";
  });

  const [pickerSessionId, setPickerSessionId] = useState<string | null>(
    () => searchParams.get("picker_session"),
  );
  const [pickerUri, setPickerUri] = useState<string | null>(null);
  const [pickerConnecting, setPickerConnecting] = useState(false);
  const [pickerImporting, setPickerImporting] = useState(false);
  const [pickerMsg, setPickerMsg] = useState(() => {
    const err = searchParams.get("picker_error");
    return err ? `Google Photos error: ${err}` : "";
  });

  const [analytics, setAnalytics] = useState<Record<string, number> | null>(() => {
    const src = initialAnalytics ?? cachedDetail?.analytics ?? null;
    return src ? (src as unknown as Record<string, number>) : null;
  });
  const [reports, setReports] = useState<RemovalReport[]>([]);
  const [reportsLoading, setReportsLoading] = useState(false);
  const [reportActionMsg, setReportActionMsg] = useState("");

  const [settingsForm, setSettingsForm] = useState({
    title: initialEvent.title,
    description: initialEvent.description,
    event_date: initialEvent.event_date,
    studio_name: initialEvent.studio_name,
    status: initialEvent.status,
    access_mode: initialEvent.access_mode,
    new_access_code: "",
    allow_browse: initialEvent.allow_browse,
    allow_face_search: initialEvent.allow_face_search,
    allow_downloads: initialEvent.allow_downloads,
    watermark_previews: initialEvent.watermark_previews,
    watermark_downloads: initialEvent.watermark_downloads,
    retention_days: initialEvent.retention_days,
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState("");

  const base = eventBaseUrl.replace(/\/$/, "");
  const qrUrl = `${base}/q/${event.qr_token}`;
  const directUrl = `${base}/e/${event.slug}`;

  // Seed client cache so repeat visits paint from memory immediately.
  useEffect(() => {
    cache.setEventDetail(initialEvent.id, {
      event: initialEvent as unknown as Record<string, unknown> & { id: string },
      drive: initialDrive as unknown as Record<string, unknown> | null,
      photos: initialPhotos ?? cachedDetail?.photos,
      analytics: initialAnalytics ?? cachedDetail?.analytics ?? null,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialEvent.id]);

  const loadPhotos = useCallback(async () => {
    setPhotosLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      const res = await fetch(`/api/events/${event.id}/photos?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        const nextPhotos = data.photos ?? [];
        setPhotos(nextPhotos);
        if (statusFilter === "all" && sourceFilter === "all") {
          cache.patchEventDetail(event.id, { photos: nextPhotos });
        }
      }
    } finally {
      setPhotosLoading(false);
    }
  }, [event.id, statusFilter, sourceFilter, cache]);

  // Skip the initial post-hydration fetch when photos were already folded into SSR.
  const skippedInitialPhotoFetch = useRef(
    initialPhotos !== undefined || cachedDetail?.photos !== undefined,
  );
  useEffect(() => {
    if (tab !== "gallery") return;
    if (skippedInitialPhotoFetch.current && statusFilter === "all" && sourceFilter === "all") {
      skippedInitialPhotoFetch.current = false;
      return;
    }
    loadPhotos();
  }, [tab, statusFilter, sourceFilter, loadPhotos]);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const res = await fetch(`/api/events/${event.id}/reports`);
      const data = await res.json();
      if (res.ok) setReports(data.reports ?? []);
    } finally {
      setReportsLoading(false);
    }
  }, [event.id]);

  useEffect(() => {
    if (tab === "requests") loadReports();
  }, [tab, loadReports]);

  useEffect(() => {
    if (tab === "analytics" && !analytics) {
      fetch(`/api/events/${event.id}/analytics`)
        .then((r) => r.json())
        .then((d) => {
          if (d.summary) {
            setAnalytics(d.summary);
            cache.patchEventDetail(event.id, { analytics: d.summary });
          }
        })
        .catch(() => undefined);
    }
  }, [tab, event.id, analytics, cache]);

  function updateTask(localId: string, patch: Partial<UploadTask>) {
    setUploads((prev) => prev.map((t) => (t.localId === localId ? { ...t, ...patch } : t)));
  }

  async function processUploadTask(task: UploadTask) {
    try {
      if (!["image/jpeg", "image/png", "image/webp"].includes(task.file.type)) {
        updateTask(task.localId, { status: "error", message: "Only JPEG, PNG, and WebP supported" });
        return;
      }
      if (task.file.size > 25 * 1024 * 1024) {
        updateTask(task.localId, { status: "error", message: "Exceeds 25 MB limit" });
        return;
      }

      updateTask(task.localId, { status: "hashing", message: "Checking duplicates…" });
      const contentHash = await sha256File(task.file);

      updateTask(task.localId, { status: "uploading", message: "Requesting upload slot…" });
      const initRes = await fetch(`/api/events/${event.id}/uploads/init`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: task.file.name,
          content_type: task.file.type,
          file_size_bytes: task.file.size,
          content_hash: contentHash,
        }),
      });
      const initData = await initRes.json();
      if (!initRes.ok) throw new Error(initData.error || "Upload init failed");

      if (initData.duplicate) {
        updateTask(task.localId, { status: "duplicate", message: initData.message });
        return;
      }

      updateTask(task.localId, { status: "uploading", message: "Uploading to R2…" });
      const putRes = await fetch(initData.upload_url, {
        method: "PUT",
        headers: { "Content-Type": task.file.type },
        body: task.file,
      });
      if (!putRes.ok) {
        throw new Error(`Storage upload failed (${putRes.status}). Check R2 CORS policy.`);
      }

      updateTask(task.localId, { status: "processing", message: "Generating previews…" });
      const completeRes = await fetch(`/api/events/${event.id}/uploads/complete`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photo_id: initData.photo_id }),
      });
      const completeData = await completeRes.json();
      if (!completeRes.ok) throw new Error(completeData.error || "Processing failed");

      updateTask(task.localId, { status: "done", message: "Visible in gallery" });
    } catch (err) {
      updateTask(task.localId, {
        status: "error",
        message: err instanceof Error ? err.message : "Upload failed",
      });
    }
  }

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const newTasks: UploadTask[] = Array.from(fileList).map((file) => ({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      status: "queued",
    }));
    setUploads((prev) => [...newTasks, ...prev].slice(0, 120));

    // Process up to 3 concurrently
    const queue = [...newTasks];
    const workers = Array.from({ length: Math.min(3, queue.length) }, async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (next) await processUploadTask(next);
      }
    });
    await Promise.all(workers);
    await loadPhotos();
    // Thumbnailing happens after the upload request returns, so poll briefly
    // until every photo has settled instead of leaving "importing" on screen.
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const stillProcessing = await photosAreProcessing(event.id);
      if (!stillProcessing) break;
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await loadPhotos();
    }

    // Photos only become searchable once they have embeddings, and the browser
    // computes those. Kick the face index once thumbnails have settled.
    if (event.allow_face_search) {
      void handleRunFaceIndex();
    }
  }

  async function photosAreProcessing(eventId: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/events/${eventId}/photos`);
      if (!res.ok) return false;
      const data = await res.json();
      const list: { status: string }[] = data.photos ?? [];
      return list.some((p) => p.status === "importing" || p.status === "pending");
    } catch {
      return false;
    }
  }

  async function handleRunFaceIndex() {
    if (indexingFaces) return;
    setIndexingFaces(true);
    setFaceMsg("Loading the face model…");
    let processed = 0;
    let faces = 0;
    let rejected = 0;
    try {
      // Embeddings are computed in this tab; the server only stores vectors.
      const { loadFaceEngine, embedEventPhoto } = await import("@/lib/face-embed-client");
      const engine = await loadFaceEngine();

      for (let round = 0; round < 400; round++) {
        const workRes = await fetch(`/api/events/${event.id}/face-index`);
        const work = await workRes.json();
        if (!workRes.ok) throw new Error(work.error || "Could not load the face-index work list");
        const batch: { photo_id: string; url: string }[] = work.photos ?? [];
        if (batch.length === 0) break;

        const results: { photo_id: string; faces: { embedding: number[]; quality_score: number; bbox: unknown }[] }[] = [];
        for (const item of batch) {
          try {
            const imgRes = await fetch(item.url);
            if (!imgRes.ok) continue;
            const blob = await imgRes.blob();
            const detected = await embedEventPhoto(engine, blob);
            results.push({ photo_id: item.photo_id, faces: detected });
          } catch {
            // Skip a photo that will not decode; it stays queued for a retry.
          }
          processed += 1;
          if (processed % 5 === 0) setFaceMsg(`Indexed ${processed} photo(s), ${faces} face(s) so far…`);
        }

        if (results.length === 0) break;
        const postRes = await fetch(`/api/events/${event.id}/face-index`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model_version: work.model_version, results }),
        });
        const posted = await postRes.json();
        if (!postRes.ok) throw new Error(posted.error || "Face indexing failed");
        faces += posted.indexed_faces ?? 0;
        rejected += (posted.rejected ?? []).length;
      }

      setFaceMsg(
        `Indexed ${processed} photo(s), stored ${faces} face(s)${rejected > 0 ? `, ${rejected} skipped` : ""}.`,
      );
      await loadPhotos();
    } catch (err) {
      setFaceMsg(err instanceof Error ? err.message : "Face indexing failed");
    } finally {
      setIndexingFaces(false);
    }
  }

  async function setCover(photoId: string) {
    await fetch(`/api/events/${event.id}/photos/${photoId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_cover: true }),
    });
    await loadPhotos();
  }

  async function deletePhoto(photoId: string) {
    if (!confirm("Permanently remove this photo and its previews?")) return;
    await fetch(`/api/events/${event.id}/photos/${photoId}`, { method: "DELETE" });
    await loadPhotos();
  }

  async function copyText(key: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  }

  async function handleRotateQr() {
    if (!confirm("Rotate the QR code? The previously printed QR code and active guest sessions will stop working.")) return;
    setRotatingQr(true);
    try {
      const res = await fetch(`/api/events/${event.id}/qr`, { method: "POST" });
      const data = await res.json();
      if (res.ok && data.event) {
        setEvent((prev) => ({
          ...prev,
          qr_token: data.event.qr_token,
          access_version: data.event.access_version,
        }));
      }
    } finally {
      setRotatingQr(false);
    }
  }

  async function handleSaveDrive(e: React.FormEvent) {
    e.preventDefault();
    setDriveSaving(true);
    setDriveMsg("");
    try {
      const res = await fetch(`/api/events/${event.id}/drive`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folder_url: driveUrl, include_nested_folders: includeNested }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save Drive folder");
      setDriveConn(data.connection);
      setDriveMsg("Folder saved. Now click Connect Google Drive to authorize read-only access.");
    } catch (err) {
      setDriveMsg(err instanceof Error ? err.message : "Error saving folder");
    } finally {
      setDriveSaving(false);
    }
  }

  async function handleConnectDrive() {
    setDriveConnecting(true);
    setDriveMsg("");
    try {
      const res = await fetch(`/api/events/${event.id}/drive/connect`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start Google OAuth");
      window.location.href = data.auth_url;
    } catch (err) {
      setDriveMsg(err instanceof Error ? err.message : "Could not connect Drive");
      setDriveConnecting(false);
    }
  }

  async function handleSyncDrive() {
    setDriveSyncing(true);
    setDriveMsg("");
    try {
      const res = await fetch(`/api/events/${event.id}/drive/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "manual" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Sync failed");
      if (data.connection) setDriveConn(data.connection);
      const s = data.summary;
      setDriveMsg(
        `Sync complete: ${s.imported} imported, ${s.skipped} skipped, ${s.removed} removed, ${s.failed} failed.`,
      );
      await loadPhotos();
      if (event.allow_face_search && s.imported > 0) {
        void handleRunFaceIndex();
      }
    } catch (err) {
      setDriveMsg(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setDriveSyncing(false);
    }
  }

  async function handleDisconnectDrive() {
    const confirmText = removeImportedOnDisconnect
      ? "Disconnect Drive AND permanently remove all Drive-imported photos from R2?"
      : "Disconnect Google Drive? Already-imported photos will remain in this event.";
    if (!confirm(confirmText)) return;
    await fetch(
      `/api/events/${event.id}/drive${removeImportedOnDisconnect ? "?remove_imported=true" : ""}`,
      { method: "DELETE" },
    );
    setDriveConn((prev) => (prev ? { ...prev, status: "disconnected" } : null));
    setDriveMsg(
      removeImportedOnDisconnect
        ? "Disconnected and removed Drive-imported photos."
        : "Disconnected. Existing imported photos were kept.",
    );
    setRemoveImportedOnDisconnect(false);
    if (removeImportedOnDisconnect) await loadPhotos();
  }

  async function handleReportDecision(
    reportId: string,
    status: "resolved" | "dismissed",
    removePhoto: boolean,
  ) {
    setReportActionMsg("");
    const res = await fetch(`/api/events/${event.id}/reports/${reportId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, remove_photo: removePhoto }),
    });
    if (res.ok) {
      setReportActionMsg(
        removePhoto ? "Photo removed and embeddings purged." : `Request marked ${status}.`,
      );
      await loadReports();
      if (removePhoto) await loadPhotos();
    }
  }

  const handleImportPickedPhotos = useCallback(
    async (sid: string) => {
      setPickerImporting(true);
      setPickerMsg("Importing selected photos into your event gallery…");
      try {
        const res = await fetch(`/api/events/${event.id}/photos-picker/import`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Import failed");
        const s = data.summary as { imported: number; skipped: number; failed: number };
        setPickerMsg(
          `Imported ${s.imported} photo(s)` +
            (s.skipped ? `, ${s.skipped} skipped (duplicate/video)` : "") +
            (s.failed ? `, ${s.failed} failed` : "") +
            ".",
        );
        setPickerSessionId(null);
        setPickerUri(null);
        await loadPhotos();
      } catch (err) {
        setPickerMsg(err instanceof Error ? err.message : "Google Photos import failed");
      } finally {
        setPickerImporting(false);
      }
    },
    [event.id, loadPhotos],
  );

  useEffect(() => {
    if (!pickerSessionId || pickerImporting) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function poll() {
      try {
        const res = await fetch(
          `/api/events/${event.id}/photos-picker/session?sessionId=${encodeURIComponent(pickerSessionId!)}`,
        );
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setPickerMsg(data.error || "Could not check Google Photos session.");
          setPickerSessionId(null);
          return;
        }
        if (data.pickerUri) setPickerUri(data.pickerUri);
        if (data.mediaItemsSet) {
          await handleImportPickedPhotos(pickerSessionId!);
          return;
        }
      } catch {
        // Keep polling while transient error clears
      }
      if (!cancelled) timer = setTimeout(poll, 3000);
    }

    poll();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [pickerSessionId, pickerImporting, event.id, handleImportPickedPhotos]);

  async function handleConnectGooglePhotos() {
    setPickerConnecting(true);
    setPickerMsg("");
    try {
      const res = await fetch(`/api/events/${event.id}/photos-picker/connect`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not start Google Photos authorization");
      window.location.href = data.auth_url;
    } catch (err) {
      setPickerMsg(err instanceof Error ? err.message : "Failed to connect Google Photos");
      setPickerConnecting(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsMsg("");
    try {
      const payload: Record<string, unknown> = {
        title: settingsForm.title,
        description: settingsForm.description,
        event_date: settingsForm.event_date,
        studio_name: settingsForm.studio_name,
        status: settingsForm.status,
        access_mode: settingsForm.access_mode,
        allow_browse: settingsForm.allow_browse,
        allow_face_search: settingsForm.allow_face_search,
        allow_downloads: settingsForm.allow_downloads,
        watermark_previews: settingsForm.watermark_previews,
        watermark_downloads: settingsForm.watermark_downloads,
        retention_days: settingsForm.retention_days,
      };
      if (settingsForm.new_access_code.trim()) {
        payload.access_code = settingsForm.new_access_code.trim();
      }
      const res = await fetch(`/api/events/${event.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save settings");
      setEvent(data.event);
      cache.patchEventDetail(event.id, {
        event: data.event as unknown as Record<string, unknown> & { id: string },
      });
      cache.invalidateEvents();
      void cache.revalidateEvents(true);
      setSettingsForm((prev) => ({ ...prev, new_access_code: "" }));
      setSettingsMsg("Settings saved.");
    } catch (err) {
      setSettingsMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleDeleteEvent() {
    if (!confirm(`Permanently delete "${event.title}" and all its photos from Cloudflare R2?`)) return;
    const res = await fetch(`/api/events/${event.id}`, { method: "DELETE" });
    if (res.ok) {
      cache.invalidateEventDetail(event.id);
      cache.invalidateEvents();
      void cache.revalidateEvents(true);
      router.push("/events");
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href="/events"
            prefetch={true}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#5d6058] hover:text-[#0e4332]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All events
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{event.title}</h1>
            <span className="rounded-full border border-[#d7d2c4] bg-[#fbf9f3] px-2.5 py-0.5 text-xs font-medium capitalize text-[#5d6058]">
              {event.status}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#5d6058]">
            {event.event_date} · {event.access_mode === "private_code" ? "Private code" : "Unlisted link"} · {photos.length} photos loaded
          </p>
        </div>

        <a
          href={directUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3.5 py-2 text-sm font-medium text-[#0e4332] hover:bg-[#ebe6d9]"
        >
          <ExternalLink className="h-4 w-4" />
          Open guest site
        </a>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 overflow-x-auto border-b border-[#d7d2c4]">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              tab === t.id
                ? "border-[#0e4332] text-[#0e4332]"
                : "border-transparent text-[#5d6058] hover:text-[#0e4332]"
            }`}
          >
            <t.icon className="h-4 w-4" />
            {t.label}
          </button>
        ))}
      </div>

      {/* Gallery & Direct Upload */}
      {tab === "gallery" && (
        <div className="space-y-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${
              dragging
                ? "border-[#0e4332] bg-[#ebe6d9]"
                : "border-[#c8c2b2] bg-[#fbf9f3] hover:border-[#0e4332]"
            }`}
          >
            <Upload className="mx-auto h-7 w-7 text-[#0e4332]" />
            <p className="mt-3 text-sm font-medium">
              Drag & drop JPEG, PNG, or WebP images here
            </p>
            <p className="mt-1 text-xs text-[#5d6058]">
              Direct upload to Cloudflare R2 · Auto SHA-256 deduplication · Strips EXIF & builds 320/640/1280px WebP previews
            </p>
            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326]">
              Select photos
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="sr-only"
                onChange={(e) => handleFiles(e.target.files)}
              />
            </label>
          </div>

          {uploads.length > 0 && (
            <div className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-4">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5d6058]">
                  Upload queue ({uploads.length})
                </p>
                <button
                  type="button"
                  onClick={() => setUploads([])}
                  className="text-xs text-[#5d6058] hover:text-[#0e4332]"
                >
                  Clear
                </button>
              </div>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {uploads.map((u) => (
                  <div
                    key={u.localId}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#f4f1e8] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{u.file.name}</p>
                      <p className="text-[#5d6058]">
                        {formatBytes(u.file.size)} {u.message ? `· ${u.message}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {u.status === "error" && (
                        <button
                          type="button"
                          onClick={() => processUploadTask(u)}
                          className="rounded border border-[#d7d2c4] bg-[#fbf9f3] px-2 py-0.5 text-[11px] font-medium hover:bg-[#ebe6d9]"
                        >
                          Retry
                        </button>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium capitalize ${
                          u.status === "done"
                            ? "bg-[#e7efe9] text-[#0e4332]"
                            : u.status === "error"
                              ? "bg-rose-50 text-rose-700"
                              : u.status === "duplicate"
                                ? "bg-[#f5ecd8] text-amber-700"
                                : "bg-stone-100 text-stone-700"
                        }`}
                      >
                        {u.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-1.5 text-xs outline-none"
              >
                <option value="all">All statuses</option>
                <option value="visible">Visible</option>
                <option value="searchable">Searchable</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-lg border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-1.5 text-xs outline-none"
              >
                <option value="all">All sources</option>
                <option value="direct">Direct upload</option>
                <option value="drive">Google Drive</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              {event.allow_face_search && (
                <button
                  type="button"
                  disabled={indexingFaces}
                  onClick={handleRunFaceIndex}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium hover:bg-[#ebe6d9] disabled:opacity-50"
                >
                  {indexingFaces && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Index faces
                </button>
              )}
              <button
                type="button"
                onClick={loadPhotos}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium hover:bg-[#ebe6d9]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </button>
            </div>
          </div>
          {faceMsg && (
            <p className="text-xs text-[#5d6058]">{faceMsg}</p>
          )}

          {photosLoading ? (
            <div className="flex items-center justify-center py-16 text-sm text-[#5d6058]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading gallery…
            </div>
          ) : photos.length === 0 ? (
            <div className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] py-16 text-center text-sm text-[#5d6058]">
              No photos in this event yet. Upload a batch above to see instant previews.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="group relative overflow-hidden rounded-xl border border-[#d7d2c4] bg-[#fbf9f3]"
                >
                  <div className="aspect-[4/3] bg-[#ebe6d9]">
                    {photo.thumb_url ? (
                      <img
                        src={photo.thumb_url}
                        alt={photo.original_filename}
                        className="h-full w-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-[#5d6058]">
                        {photo.status}
                      </div>
                    )}
                  </div>
                  <div className="p-2.5">
                    <p className="truncate text-xs font-medium">{photo.original_filename}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-[#5d6058]">
                      <span className="capitalize">
                        {photo.status}
                        {photo.status === "searchable" && typeof photo.face_count === "number"
                          ? ` (${photo.face_count}f)`
                          : ""}
                      </span>
                      <span>{formatBytes(photo.file_size_bytes)}</span>
                    </div>
                  </div>
                  <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100">
                    <button
                      type="button"
                      onClick={() => setCover(photo.id)}
                      title="Set as cover"
                      className={`rounded-lg p-1.5 backdrop-blur ${
                        photo.is_cover ? "bg-amber-400 text-[#0e4332]" : "bg-black/60 text-white"
                      }`}
                    >
                      <Star className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePhoto(photo.id)}
                      title="Delete photo"
                      className="rounded-lg bg-black/60 p-1.5 text-white backdrop-blur hover:bg-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {photo.is_cover && (
                    <span className="absolute left-2 top-2 rounded-md bg-[#fbf9f3]/95 px-1.5 py-0.5 text-[10px] font-semibold">
                      Cover
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Share & QR */}
      {tab === "design" && (
        <EventPageDesigner
          eventId={event.id}
          title={event.title}
          description={event.description}
          eventDate={event.event_date}
          studioName={event.studio_name}
          allowBrowse={event.allow_browse}
          allowFaceSearch={event.allow_face_search}
          directUrl={directUrl}
          photos={photos}
          initialConfig={event.page_config}
          onSaved={(nextConfig) => {
            setEvent((prev) => ({ ...prev, page_config: nextConfig }));
          }}
        />
      )}

      {tab === "qr" && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="flex flex-col items-center rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-8 text-center">
            <img
              key={event.qr_token}
              src={`/api/events/${event.id}/qr?format=png&v=${event.qr_token}`}
              alt="Event QR Code"
              className="h-60 w-60 rounded-xl border border-[#d7d2c4] p-2"
            />
            <p className="mt-4 text-sm font-semibold">{event.title}</p>
            <p className="mt-1 break-all text-xs text-[#5d6058]">{qrUrl}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <a
                href={`/api/events/${event.id}/qr?format=png`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0e4332] px-4 py-2 text-xs font-medium text-white hover:bg-[#0a3326]"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </a>
              <a
                href={`/api/events/${event.id}/qr?format=pdf`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#d7d2c4] px-4 py-2 text-xs font-medium text-[#0e4332] hover:bg-[#ebe6d9]"
              >
                <Download className="h-3.5 w-3.5" />
                Printable PDF
              </a>
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
            <h2 className="text-base font-semibold">Event links & revocation</h2>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                QR-attributed link (printed inside QR)
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={qrUrl}
                  className="flex-1 rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => copyText("qr", qrUrl)}
                  className="rounded-xl border border-[#d7d2c4] px-3 py-2 text-xs font-medium hover:bg-[#ebe6d9]"
                >
                  {copiedKey === "qr" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-[#5d6058]">
                Direct event URL
              </label>
              <div className="flex gap-2">
                <input
                  readOnly
                  value={directUrl}
                  className="flex-1 rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => copyText("direct", directUrl)}
                  className="rounded-xl border border-[#d7d2c4] px-3 py-2 text-xs font-medium hover:bg-[#ebe6d9]"
                >
                  {copiedKey === "direct" ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#ebe6d9] p-4 text-xs text-[#5d6058]">
              The QR stays valid even when you edit details or upload new photos. If the printed
              code is compromised, rotating it immediately invalidates old QR links and active guest sessions.
            </div>

            <button
              type="button"
              disabled={rotatingQr}
              onClick={handleRotateQr}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-50"
            >
              {rotatingQr ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Rotate & revoke old QR
            </button>
          </div>
        </div>
      )}

      {/* Google Drive (Phase 3 ready) */}
      {tab === "drive" && (
        <div className="max-w-2xl space-y-5">
          {/* Google Photos Picker (one-time import) */}
          <div className="space-y-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold">Import from Google Photos</h2>
                <p className="mt-1 text-xs text-[#5d6058]">
                  Uses Google&apos;s official Photos Picker (one-time selection, up to 50 photos per batch). Copies selected photos straight into Cloudflare R2.
                </p>
              </div>
              <span className="shrink-0 rounded-full border border-[#0e4332]/20 bg-[#e7efe9] px-2.5 py-0.5 text-[11px] font-medium text-[#0e4332]">
                One-time import
              </span>
            </div>

            {pickerMsg && (
              <p className="rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-xs text-[#1a1d1b]">
                {pickerMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!pickerSessionId && (
                <button
                  type="button"
                  disabled={pickerConnecting || pickerImporting || !driveOAuthConfigured}
                  onClick={handleConnectGooglePhotos}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326] disabled:opacity-50"
                >
                  {pickerConnecting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Select from Google Photos
                </button>
              )}

              {pickerSessionId && pickerUri && !pickerImporting && (
                <>
                  <a
                    href={`${pickerUri}/autoclose`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326]"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Open Google Photos Picker
                  </a>
                  <button
                    type="button"
                    onClick={() => handleImportPickedPhotos(pickerSessionId)}
                    className="rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2 text-sm font-medium text-[#0e4332] hover:bg-[#ebe6d9]"
                  >
                    I&apos;m done selecting
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerSessionId(null);
                      setPickerUri(null);
                      setPickerMsg("");
                    }}
                    className="px-3 py-2 text-xs text-[#5d6058] hover:text-[#1a1d1b]"
                  >
                    Cancel
                  </button>
                </>
              )}

              {pickerSessionId && !pickerUri && !pickerImporting && (
                <span className="inline-flex items-center gap-2 text-xs text-[#5d6058]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0e4332]" />
                  Preparing Google Photos Picker…
                </span>
              )}

              {pickerImporting && (
                <span className="inline-flex items-center gap-2 text-xs font-medium text-[#0e4332]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Importing selected photos…
                </span>
              )}
            </div>

            {pickerSessionId && pickerUri && !pickerImporting && (
              <p className="text-[11px] text-[#5d6058]">
                Waiting for your selection — once you tap Done in Google Photos, Everframe imports them automatically.
              </p>
            )}
          </div>

          <div className="space-y-5 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold">Google Drive folder sync</h2>
              <p className="mt-1 text-xs text-[#5d6058]">
                Paste an event folder link to save it. Drive is an ingestion source only—guest thumbnails are always served from Cloudflare R2.
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[#b68436]/30 bg-[#f5ecd8] px-2.5 py-0.5 text-[11px] font-medium text-[#7a5414]">
              {driveOAuthConfigured ? "OAuth ready" : "Phase 3 pending OAuth"}
            </span>
          </div>

          {!driveOAuthConfigured && (
            <div className="rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] p-3.5 text-xs text-[#5d6058]">
              Add <code className="font-mono text-[#0e4332]">GOOGLE_CLIENT_ID</code>,{" "}
              <code className="font-mono text-[#0e4332]">GOOGLE_CLIENT_SECRET</code>, and{" "}
              <code className="font-mono text-[#0e4332]">GOOGLE_REDIRECT_URI</code> to your root{" "}
              <code className="font-mono text-[#0e4332]">.env</code> to enable live Drive authorization and webhook sync.
            </div>
          )}

          <form onSubmit={handleSaveDrive} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-sm font-medium">Google Drive folder URL</label>
              <input
                type="text"
                required
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/1AbCdEf..."
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3.5 py-2.5 text-sm outline-none focus:border-[#0e4332]"
              />
            </div>

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={includeNested}
                onChange={(e) => setIncludeNested(e.target.checked)}
                className="h-4 w-4 accent-[#0e4332]"
              />
              Include nested subfolders
            </label>

            {driveMsg && <p className="text-xs text-[#5d6058]">{driveMsg}</p>}

            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={driveSaving}
                className="inline-flex items-center gap-2 rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-4 py-2 text-sm font-medium text-[#0e4332] hover:bg-[#ebe6d9] disabled:opacity-50"
              >
                <FolderSync className="h-4 w-4" />
                Save folder
              </button>

              {driveConn && driveOAuthConfigured && (
                <button
                  type="button"
                  disabled={driveConnecting}
                  onClick={handleConnectDrive}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326] disabled:opacity-50"
                >
                  {driveConnecting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {driveConn.status === "connected" || driveConn.status === "syncing"
                    ? "Reconnect Drive"
                    : "Connect Google Drive"}
                </button>
              )}

              {driveConn && (driveConn.status === "connected" || driveConn.status === "error") && (
                <button
                  type="button"
                  disabled={driveSyncing}
                  onClick={handleSyncDrive}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326] disabled:opacity-50"
                >
                  {driveSyncing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <RefreshCw className="h-4 w-4" />
                  )}
                  Sync now
                </button>
              )}
            </div>
          </form>

          {driveConn && (
            <div className="space-y-3 border-t border-[#e6e1d4] pt-4 text-xs text-[#5d6058]">
              <div className="space-y-1">
                <p><strong>Folder ID:</strong> <span className="font-mono">{driveConn.folder_id}</span></p>
                <p><strong>Status:</strong> <span className="font-medium capitalize text-[#0e4332]">{driveConn.status.replace("_", " ")}</span></p>
                <p><strong>Drive photos imported:</strong> {driveConn.file_count_discovered ?? 0}</p>
                <p><strong>Last sync:</strong> {driveConn.last_synced_at ? new Date(driveConn.last_synced_at).toLocaleString() : "Never"}</p>
                {event.allow_face_search && (
                  <p className="text-[#5d6058]">
                    <strong>Face indexing:</strong> Runs free in your browser automatically after uploads/Sync now. Keep this event tab open while indexing; photos synced while away will index next time you open this tab.
                  </p>
                )}
                {driveConn.last_error && (
                  <p className="text-[#7a5414]"><strong>Note:</strong> {driveConn.last_error}</p>
                )}
              </div>

              {driveConn.status !== "disconnected" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#f4f1e8] p-3">
                  <label className="flex items-center gap-2 text-xs text-[#5d6058]">
                    <input
                      type="checkbox"
                      checked={removeImportedOnDisconnect}
                      onChange={(e) => setRemoveImportedOnDisconnect(e.target.checked)}
                      className="h-3.5 w-3.5 accent-rose-600"
                    />
                    Also remove imported Drive photos from R2 when disconnecting
                  </label>
                  <button
                    type="button"
                    onClick={handleDisconnectDrive}
                    className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      )}

      {/* Removal / Wrong-Match Requests */}
      {tab === "requests" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Guest removal & wrong-match requests</h2>
              <p className="text-xs text-[#5d6058]">
                Review requests submitted by guests from the event microsite. Removing a photo purges its R2 files and face embeddings.
              </p>
            </div>
            <button
              type="button"
              onClick={loadReports}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d7d2c4] bg-[#fbf9f3] px-3 py-1.5 text-xs font-medium hover:bg-[#ebe6d9]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>

          {reportActionMsg && (
            <div className="rounded-xl border border-[#0e4332]/20 bg-[#e7efe9] px-4 py-2.5 text-xs text-[#0e4332]">
              {reportActionMsg}
            </div>
          )}

          {reportsLoading ? (
            <div className="flex items-center justify-center py-12 text-sm text-[#5d6058]">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading requests…
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] py-16 text-center text-sm text-[#5d6058]">
              No removal or wrong-match requests for this event.
            </div>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-16 overflow-hidden rounded-lg bg-[#ebe6d9]">
                      {r.photo_thumb_url && (
                        <img
                          src={r.photo_thumb_url}
                          alt={r.photo_filename}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </div>
                    <div className="text-xs">
                      <p className="font-semibold capitalize text-[#0e4332]">
                        {r.request_type.replace("_", " ")} ·{" "}
                        <span className="font-normal text-[#5d6058]">{r.status}</span>
                      </p>
                      <p className="text-[#5d6058]">{r.photo_filename}</p>
                      {r.reason && <p className="mt-0.5 text-[#5d6058]">{r.reason}</p>}
                      <p className="mt-0.5 text-[11px] text-[#7a7c73]">
                        {new Date(r.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                  {r.status === "open" && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleReportDecision(r.id, "resolved", true)}
                        className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
                      >
                        Remove photo & resolve
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReportDecision(r.id, "dismissed", false)}
                        className="rounded-lg border border-[#d7d2c4] px-3 py-1.5 text-xs font-medium hover:bg-[#ebe6d9]"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Analytics */}
      {tab === "analytics" && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold">Anonymous event analytics</h2>
              <p className="text-xs text-[#5d6058]">
                No selfies or biometric records are stored. Unique sessions are estimates from privacy-first tokens.
              </p>
            </div>
            <a
              href={`/api/events/${event.id}/analytics?format=csv`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d7d2c4] bg-[#fbf9f3] px-3.5 py-2 text-xs font-medium hover:bg-[#ebe6d9]"
            >
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </a>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "QR-attributed visits", value: analytics?.qr_visits ?? 0 },
              { label: "Est. unique sessions", value: analytics?.estimated_unique_sessions ?? 0 },
              { label: "Gallery opens", value: analytics?.gallery_opens ?? 0 },
              { label: "Downloads requested", value: analytics?.download_requests ?? 0 },
              { label: "Photo views", value: analytics?.photo_views ?? 0 },
              { label: "Selfie attempts", value: analytics?.selfie_attempts ?? 0 },
              { label: "Selfie completions", value: analytics?.selfie_completes ?? 0 },
              { label: "Zero-match searches", value: analytics?.selfie_zero_matches ?? 0 },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-5">
                <p className="text-xs text-[#5d6058]">{s.label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight">{s.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Settings */}
      {tab === "settings" && (
        <form onSubmit={handleSaveSettings} className="max-w-2xl space-y-5 rounded-2xl border border-[#d7d2c4] bg-[#fbf9f3] p-6">
          <h2 className="text-base font-semibold">Event settings</h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Event name</label>
              <input
                type="text"
                value={settingsForm.title}
                onChange={(e) => setSettingsForm({ ...settingsForm, title: e.target.value })}
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Status</label>
              <select
                value={settingsForm.status}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    status: e.target.value as SafeEvent["status"],
                  })
                }
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="unpublished">Unpublished</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Access mode</label>
              <select
                value={settingsForm.access_mode}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    access_mode: e.target.value as "unlisted" | "private_code",
                  })
                }
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm"
              >
                <option value="private_code">Private access code</option>
                <option value="unlisted">Unlisted QR link</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                New access code (optional)
              </label>
              <input
                type="text"
                value={settingsForm.new_access_code}
                onChange={(e) => setSettingsForm({ ...settingsForm, new_access_code: e.target.value })}
                placeholder={event.has_access_code ? "Leave blank to keep existing" : "Enter 4–32 chars"}
                className="w-full rounded-xl border border-[#d7d2c4] bg-[#f4f1e8] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {[
              { key: "allow_browse" as const, label: 'Allow "View all photos"' },
              { key: "allow_face_search" as const, label: 'Allow consent-based "Find my photos"' },
              { key: "allow_downloads" as const, label: "Allow guest downloads" },
              { key: "watermark_previews" as const, label: "Watermark previews" },
              { key: "watermark_downloads" as const, label: "Watermark downloads" },
            ].map((item) => (
              <label key={item.key} className="flex items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={settingsForm[item.key]}
                  onChange={(e) => setSettingsForm({ ...settingsForm, [item.key]: e.target.checked })}
                  className="h-4 w-4 accent-[#0e4332]"
                />
                {item.label}
              </label>
            ))}
          </div>

          {settingsMsg && <p className="text-xs text-[#0e4332]">{settingsMsg}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e6e1d4] pt-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-xl bg-[#0e4332] px-4 py-2 text-sm font-medium text-white hover:bg-[#0a3326] disabled:opacity-50"
            >
              {savingSettings ? "Saving…" : "Save settings"}
            </button>
            <button
              type="button"
              onClick={handleDeleteEvent}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="h-4 w-4" />
              Delete event
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
