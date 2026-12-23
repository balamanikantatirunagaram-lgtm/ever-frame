# Everframe

Event photography delivery platform built with **Next.js 15 (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase (`pgvector`)**, and **Cloudflare R2**.

## Structure

- `photostudio/` (`:3000`) — Photographer Studio, Guest event microsite (`/e/:slug`), QR route (`/q/:token`), marketing/legal pages (`/`, `/get-started`, `/privacy`, `/terms`, `/biometric-notice`), and installable PWA.
- `admin/` (`:3001`) — Platform Admin Console (overview, per-photographer storage & analytics, event moderation, operations/takedowns, audit logs, settings).
- `supabase/migrations/` — PostgreSQL + `pgvector` migrations (`0001` through `0017`).
- `.env` — Shared local environment variables (never committed; see `.env.example`).

## Setup

### 1. Database migrations
Run `supabase/migrations/0001` through `0017` in order in **Supabase Dashboard → SQL Editor** (skip `0002` and `0011` on a clean install).

### 2. Cloudflare R2 CORS
In **Cloudflare R2 → Bucket → Settings → CORS Policy**, allow `GET`, `PUT`, `HEAD` from your app origins (`http://localhost:3000`, `http://localhost:3001`, and your production Vercel/custom domains) with `AllowedHeaders: ["*"]` and `ExposeHeaders: ["ETag", "Content-Length", "Content-Type"]`.

### 3. Run locally
```bash
# Terminal 1 — Studio & Guest Microsite (:3000)
cd photostudio && npm install && npm run dev

# Terminal 2 — Admin Console (:3001)
cd admin && npm install && npm run dev
```

### 4. Admin access
Sign up with `balabot0204@gmail.com` (`0001` auto-promotes this address to `role = 'admin'`), then sign in at `admin` (`/login`). Enable MFA in Supabase Auth before production launch.

## Architecture & Launch Notes

- **On-device selfie search:** Runs 100% in the browser via `onnxruntime-web/wasm` (`det_500m.onnx` + `w600k_mbf.onnx` + `ort-wasm-simd-threaded.wasm` in `photostudio/public/face/`). Raw selfies never leave the guest's device; only a 512-d unit vector is matched against `pgvector` (`face_match_threshold`, default `0.40`).
  - *Licensing:* Bundled InsightFace `buffalo_s` weights are **non-commercial research use only** — swap or license weights before charging paying clients.
  - *Bandwidth:* Set `NEXT_PUBLIC_FACE_MODEL_BASE` to an R2/CDN URL in production to offload the ~18 MB gzipped model assets from Vercel bandwidth.
- **Google integrations:** Uses `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` (`/api/drive/callback`) for both read-only Google Drive folder sync (`drive.readonly`) and one-time Google Photos Picker imports (`photospicker.mediaitems.readonly`).
- **Scheduled jobs:** Trigger `POST /api/integrations/google-drive/reconcile`, `POST /api/integrations/retention`, and `POST /api/integrations/upload-sweep` with `Authorization: Bearer <DRIVE_WEBHOOK_SECRET>`.
