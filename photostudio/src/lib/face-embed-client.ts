/**
 * Browser-side face detection + embedding (no Python, no PyTorch, no GPU).
 *
 * SCRFD det_500m finds faces, ArcFace w600k_mbf produces a 512-d embedding that
 * is L2-normalised and directly comparable with the vectors in
 * public.face_embeddings (vector(512)) through pgvector's cosine operator.
 *
 * The same module is used in two places:
 *   - the guest event page, to turn a selfie into one embedding on the phone
 *     (the photo itself never leaves the device)
 *   - the studio workspace, to embed uploaded event photos before they are
 *     written to face_embeddings
 *
 * Models live in /face/ (public/face/). They are ~29.6 MB raw (~17.9 MB gzipped
 * over CDN) and are cached immutably by the browser after the first load.
 */

export const EMBEDDING_MODEL_VERSION = "arcface-mbf-w600k-v1";

/** Detection thresholds. SCRFD scores are not calibrated like MTCNN's, so the
 *  old 0.88 / 0.90 floors do not carry over: real faces on SCRFD commonly score
 *  0.80-0.90, and an 0.88 floor drops most of them. */
export const DETECT_THRESHOLD = 0.5;
/** Minimum face box, in source-image pixels. */
export const MIN_BOX_PX_PHOTO = 40;
export const MIN_BOX_PX_SELFIE = 64;

const INPUT_SIZE = 640;
const STRIDES = [8, 16, 32] as const;
const NUM_ANCHORS = 2;

// ArcFace 5-point template for a 112x112 crop.
const ARC_REF: ReadonlyArray<readonly [number, number]> = [
  [38.2946, 51.6963],
  [73.5318, 51.5014],
  [56.0252, 71.7366],
  [41.5493, 92.3655],
  [70.7299, 92.2041],
];

export type FaceBBox = { x1: number; y1: number; x2: number; y2: number };

export type DetectedFace = {
  embedding: number[];
  quality_score: number;
  bbox: FaceBBox;
};

export type FaceQueryErrorCode = "no_face" | "multiple_faces" | "decode_error";

export class FaceQueryError extends Error {
  code: FaceQueryErrorCode;
  constructor(code: FaceQueryErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = "FaceQueryError";
  }
}

type OrtModule = typeof import("onnxruntime-web/wasm");
type OrtSession = import("onnxruntime-web/wasm").InferenceSession;

export type FaceEngine = {
  ort: OrtModule;
  detector: OrtSession;
  embedder: OrtSession;
};

let enginePromise: Promise<FaceEngine> | null = null;

/**
 * Where the models and the ORT runtime are served from.
 *
 * Default is the copy in photostudio/public/face/. Set NEXT_PUBLIC_FACE_MODEL_BASE
 * to an R2 or CDN prefix (e.g. https://cdn.example.com/face/) so the ~31 MB of
 * assets are downloaded from R2 instead of counting against Vercel bandwidth.
 * The prefix must be CORS-readable from the app origin; see README.
 */
function modelBase(): string {
  const raw = (process.env.NEXT_PUBLIC_FACE_MODEL_BASE ?? "").trim();
  const base = raw || "/face/";
  return base.endsWith("/") ? base : `${base}/`;
}

/** Load ORT (WASM-only build) + both models once per browser tab. */
export function loadFaceEngine(): Promise<FaceEngine> {
  if (enginePromise) return enginePromise;
  enginePromise = (async () => {
    // Use the WASM-only entry so ORT loads ort-wasm-simd-threaded.{mjs,wasm}
    // from /face/ instead of requesting missing *.jsep.{mjs,wasm} WebGPU files.
    const ort = await import("onnxruntime-web/wasm");
    // Single-threaded SIMD, no proxy worker: works reliably on Safari/iOS/Android
    // without COOP/COEP headers that would block cross-origin R2 images.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    const base = modelBase();
    ort.env.wasm.wasmPaths = base;
    const [detector, embedder] = await Promise.all([
      ort.InferenceSession.create(`${base}det_500m.onnx`, { executionProviders: ["wasm"] }),
      ort.InferenceSession.create(`${base}w600k_mbf.onnx`, { executionProviders: ["wasm"] }),
    ]);
    return { ort, detector, embedder };
  })().catch((err) => {
    // Never cache a rejected promise forever so retries work without a reload.
    enginePromise = null;
    throw err;
  });
  return enginePromise;
}

async function decode(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob);
  } catch {
    throw new FaceQueryError("decode_error", "Could not read that image. Try a JPEG or PNG photo.");
  }
}

/**
 * Least-squares similarity transform (4 parameters) mapping the detected
 * 5 landmarks onto the ArcFace template. Matches the alignment the Python
 * worker did with cv2.estimateAffinePartial2D.
 */
function similarityTransform(
  src: ReadonlyArray<readonly [number, number]>,
  dst: ReadonlyArray<readonly [number, number]>,
): [number, number, number, number, number, number] | null {
  const n = src.length;
  let sx = 0, sy = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    sx += src[i][0]; sy += src[i][1];
    dx += dst[i][0]; dy += dst[i][1];
  }
  sx /= n; sy /= n; dx /= n; dy /= n;
  let num1 = 0, num2 = 0, den = 0;
  for (let i = 0; i < n; i++) {
    const x = src[i][0] - sx, y = src[i][1] - sy;
    const u = dst[i][0] - dx, v = dst[i][1] - dy;
    num1 += x * u + y * v;
    num2 += x * v - y * u;
    den += x * x + y * y;
  }
  if (den <= 1e-9) return null;
  const a = num1 / den;
  const b = num2 / den;
  const tx = dx - (a * sx - b * sy);
  const ty = dy - (b * sx + a * sy);
  return [a, -b, tx, b, a, ty];
}

type RawFace = { score: number; box: [number, number, number, number]; kps: Array<[number, number]> };

async function detectFaces(engine: FaceEngine, bitmap: ImageBitmap): Promise<RawFace[]> {
  const W = INPUT_SIZE;
  const H = INPUT_SIZE;
  const iw = bitmap.width;
  const ih = bitmap.height;
  const scale = Math.min(W / iw, H / ih);
  const nw = Math.max(1, Math.round(iw * scale));
  const nh = Math.max(1, Math.round(ih * scale));
  const detScale = nh / ih;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new FaceQueryError("decode_error", "This browser cannot process images.");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(bitmap, 0, 0, nw, nh);

  const px = ctx.getImageData(0, 0, W, H).data;
  const plane = W * H;
  const input = new Float32Array(3 * plane);
  for (let i = 0, p = 0; i < plane; i++, p += 4) {
    input[i] = (px[p] - 127.5) / 128;
    input[plane + i] = (px[p + 1] - 127.5) / 128;
    input[2 * plane + i] = (px[p + 2] - 127.5) / 128;
  }

  const { ort, detector } = engine;
  const outputs = await detector.run({
    [detector.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, H, W]),
  });
  const names = detector.outputNames;

  const scores: number[] = [];
  const boxes: Array<[number, number, number, number]> = [];
  const kpss: Array<Array<[number, number]>> = [];

  for (let s = 0; s < STRIDES.length; s++) {
    const stride = STRIDES[s];
    const score = outputs[names[s]].data as Float32Array;
    const bbox = outputs[names[s + 3]].data as Float32Array;
    const kps = outputs[names[s + 6]].data as Float32Array;
    const hh = H / stride;
    const ww = W / stride;
    for (let j = 0; j < hh * ww; j++) {
      for (let a = 0; a < NUM_ANCHORS; a++) {
        const idx = j * NUM_ANCHORS + a;
        if (score[idx] < DETECT_THRESHOLD) continue;
        const ax = (j % ww) * stride;
        const ay = Math.floor(j / ww) * stride;
        scores.push(score[idx]);
        boxes.push([
          ax - bbox[idx * 4] * stride,
          ay - bbox[idx * 4 + 1] * stride,
          ax + bbox[idx * 4 + 2] * stride,
          ay + bbox[idx * 4 + 3] * stride,
        ]);
        const pts: Array<[number, number]> = [];
        for (let k = 0; k < 5; k++) {
          pts.push([ax + kps[idx * 10 + k * 2] * stride, ay + kps[idx * 10 + k * 2 + 1] * stride]);
        }
        kpss.push(pts);
      }
    }
  }

  // Greedy NMS, same IoU rule as the worker's cv2.dnn.NMSBoxes.
  const order = scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a]);
  const suppressed = new Array<boolean>(scores.length).fill(false);
  const keep: number[] = [];
  for (const i of order) {
    if (suppressed[i]) continue;
    keep.push(i);
    const a = boxes[i];
    for (const j of order) {
      if (suppressed[j] || j === i) continue;
      const b = boxes[j];
      const x1 = Math.max(a[0], b[0]);
      const y1 = Math.max(a[1], b[1]);
      const x2 = Math.min(a[2], b[2]);
      const y2 = Math.min(a[3], b[3]);
      const inter = Math.max(0, x2 - x1 + 1) * Math.max(0, y2 - y1 + 1);
      const union = (a[2] - a[0] + 1) * (a[3] - a[1] + 1) + (b[2] - b[0] + 1) * (b[3] - b[1] + 1) - inter;
      if (inter / union > 0.4) suppressed[j] = true;
    }
  }

  return keep.map((i) => ({
    score: scores[i],
    box: [
      boxes[i][0] / detScale,
      boxes[i][1] / detScale,
      boxes[i][2] / detScale,
      boxes[i][3] / detScale,
    ] as [number, number, number, number],
    kps: kpss[i].map(([x, y]) => [x / detScale, y / detScale] as [number, number]),
  }));
}

async function embedCrop(engine: FaceEngine, bitmap: ImageBitmap, kps: Array<[number, number]>): Promise<number[] | null> {
  const m = similarityTransform(kps, ARC_REF);
  if (!m) return null;
  const canvas = document.createElement("canvas");
  canvas.width = 112;
  canvas.height = 112;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.setTransform(m[0], m[3], m[1], m[4], m[2], m[5]);
  ctx.drawImage(bitmap, 0, 0);

  const px = ctx.getImageData(0, 0, 112, 112).data;
  const plane = 112 * 112;
  const input = new Float32Array(3 * plane);
  for (let i = 0, p = 0; i < plane; i++, p += 4) {
    input[i] = (px[p] - 127.5) / 127.5;
    input[plane + i] = (px[p + 1] - 127.5) / 127.5;
    input[2 * plane + i] = (px[p + 2] - 127.5) / 127.5;
  }

  const { ort, embedder } = engine;
  const out = await embedder.run({
    [embedder.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, 112, 112]),
  });
  const vec = out[embedder.outputNames[0]].data as Float32Array;
  let norm = 0;
  for (let i = 0; i < vec.length; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm);
  if (!Number.isFinite(norm) || norm <= 1e-8) return null;
  const embedding = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) embedding[i] = vec[i] / norm;
  return embedding;
}

async function embedAll(engine: FaceEngine, blob: Blob, minBoxPx: number): Promise<DetectedFace[]> {
  const bitmap = await decode(blob);
  try {
    const raw = await detectFaces(engine, bitmap);
    const faces: DetectedFace[] = [];
    for (const face of raw) {
      const [x1, y1, x2, y2] = face.box;
      if (x2 - x1 < minBoxPx || y2 - y1 < minBoxPx) continue;
      const embedding = await embedCrop(engine, bitmap, face.kps);
      if (!embedding) continue;
      faces.push({
        embedding,
        quality_score: Math.round(face.score * 10000) / 10000,
        bbox: {
          x1: Math.round(x1 * 10) / 10,
          y1: Math.round(y1 * 10) / 10,
          x2: Math.round(x2 * 10) / 10,
          y2: Math.round(y2 * 10) / 10,
        },
      });
    }
    faces.sort((a, b) => b.quality_score - a.quality_score);
    return faces;
  } finally {
    bitmap.close();
  }
}

/** Guest selfie: exactly one clear face, or a typed error for the UI. */
export async function embedSelfie(engine: FaceEngine, blob: Blob): Promise<DetectedFace> {
  const faces = await embedAll(engine, blob, MIN_BOX_PX_SELFIE);
  if (faces.length === 0) {
    throw new FaceQueryError(
      "no_face",
      "No clearly visible face detected. Please try a well-lit, front-facing selfie.",
    );
  }
  if (faces.length > 1) {
    throw new FaceQueryError(
      "multiple_faces",
      "Multiple faces detected. For privacy, please submit a selfie showing only your own face.",
    );
  }
  return faces[0];
}

/** Event photo: every usable face, strongest first. */
export async function embedEventPhoto(engine: FaceEngine, blob: Blob): Promise<DetectedFace[]> {
  return embedAll(engine, blob, MIN_BOX_PX_PHOTO);
}
