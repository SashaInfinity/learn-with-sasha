/**
 * Concept-image provider — generates ONE educational illustration per lesson
 * via the already-configured Gemini key (image-capable model, name overridable
 * with GEMINI_IMAGE_MODEL). The key stays server-side, exactly like the text
 * model; the frontend only ever receives a URL.
 *
 * Reliability contract:
 *   - Disk cache keyed by a hash of the prompt → the same concept never
 *     regenerates (dedup), and URLs stay valid across restarts/deploys.
 *   - Any failure (quota, unsupported model, bad response) returns null —
 *     the lesson then ships without an image and the existing ```diagram
 *     SVG fallback still illustrates the concept. Never a black box.
 */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Modality } from '@google/genai';
import { config } from './config.js';

const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL ?? 'gemini-2.5-flash-image';
const STORE_DIR =
  process.env.IMAGE_STORE_DIR ??
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'images');

/** Requested aspect ratio (Gemini imageConfig). Only whitelisted values are
 *  sent; unset = omit the field entirely (the API's default square output).
 *  Part of the cache key, so switching it never serves a stale shape. */
const IMAGE_ASPECT = (() => {
  const v = process.env.GEMINI_IMAGE_ASPECT ?? '';
  return ['1:1', '3:2', '2:3', '3:4', '4:3', '9:16', '16:9', '21:9'].includes(v) ? v : '';
})();

export interface ConceptImage {
  /** Stable API URL for the stored PNG. */
  url: string;
  alt: string;
}

function fileNameFor(prompt: string, variant?: string | number): string {
  const parts = [prompt, variant === undefined ? '' : `#${variant}`, IMAGE_ASPECT];
  return createHash('sha1').update(parts.join('|').trim().toLowerCase()).digest('hex') + '.png';
}

async function readCache(name: string): Promise<Buffer | null> {
  try {
    return await readFile(path.join(STORE_DIR, name));
  } catch {
    return null;
  }
}

// ── quota circuit breaker ─────────────────────────────────────────────────
// After Google reports a quota failure we STOP calling the API until the
// reported retry time: every further request fails fast (no network, no
// per-minute hammering, instant feedback for students). Daily exhaustion and
// short blips are tracked separately. This does NOT change Google's quota —
// it just stops wasting requests against a known-closed door.

interface BreakerState {
  /** Epoch ms until which API calls are skipped. */
  blockedUntil: number;
  /** True when the block came from a DAILY quota (vs a short blip). */
  daily: boolean;
  /** Human/approximate reset info when Google supplied one. */
  retryInMinutes: number | null;
}

let breaker: BreakerState = { blockedUntil: 0, daily: false, retryInMinutes: null };

export function getQuotaStatus(): {
  available: boolean;
  dailyExhausted: boolean;
  retryInMinutes: number | null;
} {
  const now = Date.now();
  return {
    available: breaker.blockedUntil <= now,
    dailyExhausted: breaker.daily && breaker.blockedUntil > now,
    retryInMinutes:
      breaker.blockedUntil > now
        ? Math.max(1, Math.round((breaker.blockedUntil - now) / 60_000))
        : breaker.retryInMinutes,
  };
}

function tripBreaker(seconds: number, daily: boolean) {
  const capped = Math.min(seconds, 24 * 3600); // never block for more than a day
  breaker = {
    blockedUntil: Date.now() + capped * 1000,
    daily,
    retryInMinutes: Math.max(1, Math.round(capped / 60)),
  };
}

// ── usage tracking ─────────────────────────────────────────────────────────
// Persisted next to the image store (no DB change): one small JSON file with
// per-day counters. Powers student-level daily limits and the status endpoint.

interface UsageDay {
  date: string; // YYYY-MM-DD (UTC)
  generated: number;
  cacheHits: number;
  blockedQuota: number;
  perUser: Record<string, number>;
}

const USAGE_FILE = path.join(STORE_DIR, 'usage.json');
let usage: UsageDay | null = null;
let usageWrite: Promise<void> = Promise.resolve();

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

async function loadUsage(): Promise<UsageDay> {
  if (usage && usage.date === todayKey()) return usage;
  try {
    const raw = JSON.parse(await readFile(USAGE_FILE, 'utf8')) as UsageDay;
    usage = raw.date === todayKey() ? raw : { date: todayKey(), generated: 0, cacheHits: 0, blockedQuota: 0, perUser: {} };
  } catch {
    usage = { date: todayKey(), generated: 0, cacheHits: 0, blockedQuota: 0, perUser: {} };
  }
  return usage;
}

/** Record a change and persist (fire-and-forget, serialized writes). */
function trackUsage(fn: (u: UsageDay) => void) {
  usageWrite = usageWrite
    .then(async () => {
      const u = await loadUsage();
      fn(u);
      await mkdir(STORE_DIR, { recursive: true });
      await writeFile(USAGE_FILE, JSON.stringify(u));
    })
    .catch(() => {}); // tracking must never break generation
}

/** Today's counters (for the status endpoint / route limits). */
export async function getUsage(): Promise<UsageDay> {
  return loadUsage();
}

/** Resolves once pending counter writes have landed (test/diagnostic aid). */
export function usageFlushed(): Promise<void> {
  return usageWrite;
}

export async function userGeneratedToday(userId: number): Promise<number> {
  const u = await loadUsage();
  return u.perUser[String(userId)] ?? 0;
}

/** The student-facing message shown while the quota is exhausted. Exact
 *  copy required by product; the reset hint is appended ONLY when Google
 *  supplied real retry information (never a guessed time). */
export const QUOTA_EXHAUSTED_MESSAGE =
  'Image generation has temporarily reached its usage limit. Your lessons and learning progress are safe. Please try again after the quota resets.';

/** Why a generation failed — mapped to a friendly, actionable message. */
export type ImageGenError =
  | { code: 'rate_limited'; message: string; daily?: boolean; retryInMinutes?: number }
  | { code: 'unsupported_model'; message: string }
  | { code: 'empty_response'; message: string }
  | { code: 'bad_image'; message: string }
  | { code: 'timeout'; message: string }
  | { code: 'api_error'; message: string };

/** Google's quota errors embed a retry delay (RetryInfo "71658s" or a human
 *  "retry in 19h54m"). Extract it — it drives the daily-vs-temporary split,
 *  the circuit breaker and the honest reset hint. */
export function extractRetrySeconds(msg: string): number | null {
  const jsonMatch = msg.match(/"retryDelay"\s*:\s*"(\d+)s"/);
  if (jsonMatch) return Number(jsonMatch[1]);
  const human = msg.match(/retry in (?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?/);
  if (human && (human[1] || human[2] || human[3])) {
    return Number(human[1] ?? 0) * 3600 + Number(human[2] ?? 0) * 60 + Number(human[3] ?? 0);
  }
  return null;
}

export type ImageGenResult =
  | { ok: true; url: string; cached: boolean }
  | { ok: false; error: ImageGenError };

/** A daily quota is one that takes more than ~45 minutes to come back. */
const isDailyQuota = (retrySeconds: number | null, msg: string) =>
  (retrySeconds !== null && retrySeconds > 45 * 60) || /per day/i.test(msg);

function rateLimitedError(retrySeconds: number | null, daily: boolean): ImageGenError {
  if (daily) {
    const hours = retrySeconds ? Math.max(1, Math.round(retrySeconds / 3600)) : null;
    return {
      code: 'rate_limited',
      daily: true,
      retryInMinutes: retrySeconds ? Math.max(1, Math.round(retrySeconds / 60)) : undefined,
      message:
        QUOTA_EXHAUSTED_MESSAGE +
        (hours ? ` (The quota resets in about ${hours} hour${hours === 1 ? '' : 's'}.)` : ''),
    };
  }
  return {
    code: 'rate_limited',
    daily: false,
    retryInMinutes: retrySeconds ? Math.max(1, Math.round(retrySeconds / 60)) : undefined,
    message: 'The image service is busy right now — please try again in a minute.',
  };
}

/** Classify an SDK/API failure for the caller. */
export function classifyError(err: unknown): ImageGenError {
  const status = (err as { status?: number } | null)?.status;
  const msg = err instanceof Error ? err.message : String(err);
  const retrySeconds = extractRetrySeconds(msg);

  if (status === 429 || /rate|quota|exhausted|resource has been/i.test(msg)) {
    return rateLimitedError(retrySeconds, isDailyQuota(retrySeconds, msg));
  }
  if (status === 404 || /not found|not supported|unsupported/i.test(msg)) {
    return {
      code: 'unsupported_model',
      message: 'Image generation is not available with the configured model.',
    };
  }
  if (/timeout|took too long|deadline/i.test(msg)) {
    return { code: 'timeout', message: 'That took too long — please try again.' };
  }
  return { code: 'api_error', message: 'Image generation failed — please try again.' };
}

/**
 * Core generator shared by the lesson illustrator and the on-demand visual
 * explainer. Generates (or reuses from the disk cache) an image for `prompt`.
 * `variant` busts the cache for explicit regeneration requests. Unlike
 * generateConceptImage (which swallows failures for lessons), this RETURNS
 * the failure so interactive callers can show a clear message.
 */
export async function generateImage(
  prompt: string,
  opts: { variant?: string | number; timeoutMs?: number; userId?: number } = {},
): Promise<ImageGenResult> {
  const name = fileNameFor(prompt, opts.variant);
  const cached = await readCache(name);
  if (cached) {
    trackUsage((u) => {
      u.cacheHits += 1;
    });
    return { ok: true, url: `/api/images/${name}`, cached: true };
  }

  // Circuit breaker: if Google already told us the quota is closed, fail
  // fast without another API call (per-minute quotas thank us).
  if (breaker.blockedUntil > Date.now()) {
    trackUsage((u) => {
      u.blockedQuota += 1;
    });
    return {
      ok: false,
      error: rateLimitedError(
        breaker.daily ? breaker.retryInMinutes !== null ? breaker.retryInMinutes! * 60 : null : 60,
        breaker.daily,
      ),
    };
  }

  const run = (async (): Promise<ImageGenResult> => {
    try {
      const ai = new GoogleGenAI({ apiKey: config.geminiApiKey });
      let base64: string | undefined;

      if (IMAGE_MODEL.startsWith('imagen')) {
        // Imagen-style API: dedicated image endpoint, base64 payload.
        const res = await ai.models.generateImages({
          model: IMAGE_MODEL,
          prompt,
        });
        base64 = res.generatedImages?.[0]?.image?.imageBytes;
      } else {
        // Gemini image-generation models: text+image modalities on generateContent.
        const res = await ai.models.generateContent({
          model: IMAGE_MODEL,
          contents: {
            parts: [
              {
                text: `Flat, clean, educational vector illustration on a light background. Clearly labeled with short readable text labels, simple shapes, arrows where they help. Modern online-learning style, orange and soft complementary colors. No watermark. ${prompt}`,
              },
            ],
          },
          config: {
            responseModalities: [Modality.TEXT, Modality.IMAGE],
            ...(IMAGE_ASPECT ? { imageConfig: { aspectRatio: IMAGE_ASPECT } } : {}),
          },
        });
        const parts = res.candidates?.[0]?.content?.parts ?? [];
        base64 = parts.find((p) => p.inlineData)?.inlineData?.data;
      }
      if (!base64) return { ok: false, error: { code: 'empty_response', message: 'The model returned no image for this prompt — try rephrasing the topic.' } };

      const buf = Buffer.from(base64, 'base64');
      // PNG magic — refuse anything that isn't a real image.
      if (buf.length < 8 || buf[0] !== 0x89 || buf[1] !== 0x50) {
        return { ok: false, error: { code: 'bad_image', message: 'The model returned an unusable image — please try again.' } };
      }

      await mkdir(STORE_DIR, { recursive: true });
      await writeFile(path.join(STORE_DIR, name), buf);
      trackUsage((u) => {
        u.generated += 1;
        if (opts.userId !== undefined) {
          const k = String(opts.userId);
          u.perUser[k] = (u.perUser[k] ?? 0) + 1;
        }
      });
      return { ok: true, url: `/api/images/${name}`, cached: false };
    } catch (err) {
      console.error('[images] generation failed:', err);
      const classified = classifyError(err);
      if (classified.code === 'rate_limited') {
        // Trip the breaker with Google's OWN retry delay when present.
        const retrySeconds = extractRetrySeconds(
          err instanceof Error ? err.message : String(err),
        );
        tripBreaker(retrySeconds ?? (classified.daily ? 6 * 3600 : 60), classified.daily ?? false);
        trackUsage((u) => {
          u.blockedQuota += 1;
        });
      }
      return { ok: false, error: classified };
    }
  })();

  const timeoutMs = opts.timeoutMs ?? 90_000;
  const timer = new Promise<ImageGenResult>((resolve) => {
    const t = setTimeout(
      () => resolve({ ok: false, error: { code: 'timeout', message: 'That took too long — please try again.' } }),
      timeoutMs,
    );
    // A pending (losing) timer must not keep the process alive on shutdown.
    t.unref?.();
  });
  return Promise.race([run, timer]);
}

/** Generate (or reuse) an educational illustration; null on any failure. */
export async function generateConceptImage(prompt: string, alt: string): Promise<ConceptImage | null> {
  const res = await generateImage(prompt);
  return res.ok ? { url: res.url, alt } : null;
}

/** Serve a cached image file (validated name) — used by the route layer. */
export async function loadImageFile(name: string): Promise<Buffer | null> {
  if (!/^[a-f0-9]{40}\.png$/.test(name)) return null;
  return readCache(name);
}
