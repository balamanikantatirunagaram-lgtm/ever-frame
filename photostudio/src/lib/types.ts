export type UserRole = "admin" | "photographer";
export type ProfileStatus = "active" | "pending" | "suspended";
export type EventStatus = "draft" | "published" | "unpublished" | "archived";
export type AccessMode = "unlisted" | "private_code";
export type MediaSource = "direct" | "drive" | "both";
export type PhotoStatus =
  | "pending"
  | "importing"
  | "visible"
  | "indexing"
  | "searchable"
  | "failed"
  | "removed";

export interface Profile {
  id: string;
  email: string;
  role: UserRole;
  display_name: string;
  studio_name: string;
  contact_phone: string;
  brand_color: string;
  status: ProfileStatus;
  event_quota: number;
  storage_quota_bytes: number;
  storage_used_bytes: number;
  created_at: string;
  updated_at: string;
}

export interface EventRecord {
  id: string;
  owner_id: string;
  slug: string;
  qr_token: string;
  title: string;
  description: string;
  event_date: string;
  timezone: string;
  studio_name: string;
  cover_key: string | null;
  status: EventStatus;
  access_mode: AccessMode;
  access_version: number;
  allow_browse: boolean;
  allow_face_search: boolean;
  allow_downloads: boolean;
  watermark_previews: boolean;
  watermark_downloads: boolean;
  media_source: MediaSource;
  retention_days: number;
  page_config?: import("@/lib/page-config").EventPageConfig;
  expires_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PhotoRecord {
  id: string;
  event_id: string;
  owner_id: string;
  source: "direct" | "drive";
  source_file_id: string | null;
  original_filename: string;
  mime_type: string;
  file_size_bytes: number;
  width: number | null;
  height: number | null;
  original_key: string;
  thumb_320_key: string | null;
  thumb_640_key: string | null;
  thumb_1280_key: string | null;
  watermark_key: string | null;
  status: PhotoStatus;
  error_message: string | null;
  face_count: number;
  is_cover: boolean;
  created_at: string;
}

export interface DriveConnection {
  id: string;
  event_id: string;
  folder_url: string;
  folder_id: string;
  include_nested_folders: boolean;
  status: "disconnected" | "pending_oauth" | "connected" | "syncing" | "error" | "expired" | "paused";
  file_count_discovered: number;
  last_synced_at: string | null;
  next_reconcile_at: string | null;
  last_error: string | null;
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
