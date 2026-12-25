/**
 * VisualModal — the "Generate Visual Explanation" action.
 *
 * Turns a topic (optionally pre-filled with lesson text the student is
 * reading) into an AI-generated educational image via the backend's Gemini
 * image pipeline. The image preview supports regenerate (fresh variant),
 * download, and "Add to chat" — which appends the picture into the active
 * learning conversation as a model turn (the chat markdown renderer shows
 * /api/images URLs as figures).
 *
 * Non-blocking by design: generation runs against the API while the modal
 * shows progress; closing it leaves the chat fully usable.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Modal from './Modal';
import Spinner from './Spinner';
import { api } from '../lib/api';
import { useToast } from '../context/ToastContext';
import { ImageIcon, DownloadIcon, PlusIcon, RefreshIcon } from './IconComponents';

/** Mirror of the backend style list (labels shown to the student). */
const STYLES: { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto — let Sasha choose' },
  { value: 'concept', label: 'Concept illustration' },
  { value: 'diagram', label: 'Labelled diagram' },
  { value: 'process', label: 'Process flow' },
  { value: 'steps', label: 'Step-by-step' },
  { value: 'math', label: 'Math visual' },
  { value: 'realworld', label: 'Real-world example' },
  { value: 'threed', label: '3D-style illustration' },
  { value: 'comparison', label: 'Comparison' },
];

interface RecentVisual {
  topic: string;
  style: string;
  url: string;
  createdAt: string;
}

/** Exact product copy for the exhausted-quota state. */
const QUOTA_MESSAGE =
  'Image generation has temporarily reached its usage limit. Your lessons and learning progress are safe. Please try again after the quota resets.';

interface QuotaInfo {
  available: boolean;
  dailyExhausted: boolean;
  retryInMinutes?: number;
}

interface VisualModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Pre-fill from a lesson message ("Generate Visual" on an AI answer). */
  prefillTopic?: string;
  prefillContext?: string;
  /** Appends the image into the active chat as a learning material. */
  onSaveToChat?: (markdown: string) => void;
}

export default function VisualModal({
  isOpen,
  onClose,
  prefillTopic,
  prefillContext,
  onSaveToChat,
}: VisualModalProps) {
  const { toast } = useToast();
  const [topic, setTopic] = useState('');
  const [addContext, setAddContext] = useState(false);
  const [style, setStyle] = useState('auto');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    url: string;
    alt: string;
    styleLabel: string;
  } | null>(null);
  const [recent, setRecent] = useState<RecentVisual[]>([]);
  /** Live quota state — fetched on open and after failures; when exhausted
   *  the banner shows BEFORE any generate attempt (fail fast, no waste). */
  const [quota, setQuota] = useState<QuotaInfo | null>(null);
  /** Bumped on regeneration — busts the server cache for a fresh image. */
  const variantRef = useRef(1);

  const loadRecent = useCallback(() => {
    api
      .recentVisuals()
      .then(({ recent: list }) => setRecent(list))
      .catch(() => {});
  }, []);

  const refreshQuota = useCallback(() => {
    api
      .visualStatus()
      .then(({ quota: q }) => setQuota(q))
      .catch(() => setQuota(null));
  }, []);

  // Prefill + reset whenever the modal opens.
  useEffect(() => {
    if (!isOpen) return;
    setTopic(prefillTopic ?? '');
    setAddContext(!!prefillContext);
    setStyle('auto');
    setBusy(false);
    setError(null);
    setResult(null);
    setQuota(null);
    variantRef.current = 1;
    loadRecent();
    refreshQuota();
  }, [isOpen, prefillTopic, prefillContext, loadRecent, refreshQuota]);

  const generate = useCallback(
    async (variant?: number) => {
      const trimmed = topic.trim();
      if (trimmed.length < 3) {
        setError('Enter a topic first — at least 3 characters (e.g. "photosynthesis").');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const res = await api.generateVisual({
          topic: trimmed,
          context:
            addContext && prefillContext ? prefillContext.slice(0, 4000) : undefined,
          style,
          variant,
        });
        setResult({ url: res.image.url, alt: res.image.alt, styleLabel: res.styleLabel });
        loadRecent();
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Image generation failed';
        setError(msg);
      } finally {
        setBusy(false);
        // Re-read the real quota state after every failure so the banner
        // reflects Google's actual answer, not a guess.
        refreshQuota();
      }
    },
    [topic, addContext, prefillContext, style, loadRecent, refreshQuota],
  );

  const download = useCallback(async () => {
    if (!result) return;
    try {
      const res = await fetch(result.url);
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `learn-with-sasha-${
        topic
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .slice(0, 40) || 'visual'
      }.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
    } catch {
      toast('Could not download the image — try again.', 'error');
    }
  }, [result, topic, toast]);

  const saveToChat = useCallback(() => {
    if (!result || !onSaveToChat) return;
    onSaveToChat(`![${result.alt}](${result.url})`);
    toast('Visual added to your chat.', 'success');
    onClose();
  }, [result, onSaveToChat, toast, onClose]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Generate Visual Explanation">
      <div className="lws-visual">
        <p className="text-[13px] text-[color:var(--lws-muted)]">
          Turn a topic into a labelled educational image — a diagram, process flow, or
          concept illustration that makes the idea easier to see.
        </p>

        <label htmlFor="visual-topic" className="lws-label">
          Topic or concept
        </label>
        <input
          id="visual-topic"
          className="lws-input"
          value={topic}
          maxLength={300}
          placeholder="e.g. photosynthesis, network topology, fractions…"
          onChange={(e) => setTopic(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !busy) void generate();
          }}
        />

        <label htmlFor="visual-style" className="lws-label">
          Visual type
        </label>
        <select
          id="visual-style"
          className="lws-input"
          value={style}
          onChange={(e) => setStyle(e.target.value)}
        >
          {STYLES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        {prefillContext && (
          <label className="lws-visual-context-toggle">
            <input
              type="checkbox"
              checked={addContext}
              onChange={(e) => setAddContext(e.target.checked)}
            />
            Match the lesson text I selected ({prefillContext.slice(0, 60).trim()}…)
          </label>
        )}

        {/* Quota banner — the REAL state from the backend, before any attempt.
            Reset time appears only when Google supplied one (never guessed). */}
        {quota && !quota.available && (
          <div className="lws-visual-quota" role="status">
            <p>{QUOTA_MESSAGE}</p>
            {quota.retryInMinutes ? (
              <p className="lws-visual-quota-retry">
                {quota.retryInMinutes >= 60
                  ? `Quota resets in about ${Math.round(quota.retryInMinutes / 60)} hour${
                      Math.round(quota.retryInMinutes / 60) === 1 ? '' : 's'
                    }.`
                  : `Quota resets in about ${quota.retryInMinutes} minute${
                      quota.retryInMinutes === 1 ? '' : 's'
                    }.`}
              </p>
            ) : null}
            <button
              type="button"
              className="lws-hint-toggle"
              onClick={refreshQuota}
              style={{ marginTop: 6 }}
            >
              Check again
            </button>
          </div>
        )}

        <button
          type="button"
          className="lws-btn lws-btn-primary lws-btn-block"
          disabled={busy || (quota !== null && !quota.available)}
          onClick={() => void generate()}
        >
          {busy ? <Spinner size="sm" /> : <ImageIcon width={15} height={15} />}
          {busy ? 'Generating…' : 'Generate Image'}
        </button>

        {busy && (
          <div className="lws-visual-progress" role="status">
            <span className="lws-skeleton lws-visual-shimmer" aria-hidden />
            <p>
              Painting your visual…{' '}
              {result
                ? 'a fresh variant is being drawn.'
                : 'this can take up to a minute.'}
            </p>
          </div>
        )}

        {error && (
          <p className="lws-visual-error" role="alert">
            {error}
          </p>
        )}

        {result && !busy && (
          <figure className="lws-visual-result">
            <img src={result.url} alt={result.alt} />
            <figcaption>
              {result.styleLabel} ·{' '}
              <span className="lws-visual-ai">
                AI-generated visual — always double-check labels against your lesson.
              </span>
            </figcaption>
          </figure>
        )}

        {result && !busy && (
          <div className="lws-visual-actions">
            <button
              type="button"
              className="lws-btn lws-btn-secondary lws-btn-sm"
              onClick={() => void generate(++variantRef.current)}
            >
              <RefreshIcon width={14} height={14} /> Regenerate
            </button>
            <button
              type="button"
              className="lws-btn lws-btn-secondary lws-btn-sm"
              onClick={() => void download()}
            >
              <DownloadIcon width={14} height={14} /> Download
            </button>
            {onSaveToChat && (
              <button
                type="button"
                className="lws-btn lws-btn-soft lws-btn-sm"
                onClick={saveToChat}
              >
                <PlusIcon width={14} height={14} /> Add to chat
              </button>
            )}
          </div>
        )}

        {recent.length > 0 && (
          <div className="lws-visual-recent">
            <span className="lws-rail-label text-[11px] font-bold uppercase tracking-[0.08em]">
              Recent visuals
            </span>
            <div className="lws-visual-recent-grid">
              {recent.slice(0, 6).map((r) => (
                <button
                  key={r.url}
                  type="button"
                  className="lws-visual-thumb"
                  title={r.topic}
                  onClick={() => {
                    setTopic(r.topic);
                    setResult({
                      url: r.url,
                      alt: `Educational visual about ${r.topic}`,
                      styleLabel: 'Recent',
                    });
                    setError(null);
                  }}
                >
                  <img src={r.url} alt={r.topic} loading="lazy" />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
