/**
 * Voice playback manager for Sasha's spoken replies.
 *
 * Single playback at a time (new speak() interrupts the previous). Pipes audio
 * through a Web Audio AnalyserNode so the 3D stage can drive Sasha's talk
 * animation from the live amplitude.
 *
 * Latency: replies are spoken in sentence-sized chunks (see speechChunks.ts).
 * The FIRST chunk synthesizes alone and starts playing immediately; the rest
 * synthesize one chunk ahead while audio is playing. Time-to-first-audio is
 * the synthesis of one sentence — not of the whole reply.
 *
 * Exposed controls (besides speak/stop):
 *   - mute / unmute
 *   - pause / resume (the current clip)
 *   - rate (0.75–1.5) and volume (0–1) — applied live and remembered
 *   - warmUp() — pre-create the AudioContext after a user gesture
 *
 * This is a singleton (module-level) so the audio graph persists across route
 * changes; React reads its state via VoiceContext.
 */
import { splitIntoSpeechChunks, stripMarkdown } from './speechChunks';

type Listener = () => void;

class VoiceManager {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private source: MediaElementAudioSourceNode | null = null;
  private buf: Float32Array | null = null;

  private muted = false;
  private speaking = false;
  private fetching = false; // true while the next clip is being synthesized
  private amplitude = 0; // 0..1, smoothed RMS of the current frame
  private speakingText = ''; // the text currently being spoken (for the UI)

  // Progressive playback bookkeeping. `generation` invalidates every in-flight
  // fetch/play of a superseded speak() — stale results are dropped quietly.
  private generation = 0;
  private queue: string[] = [];
  private currentUrl: string | null = null;
  private currentSettle: (() => void) | null = null; // resolves the playing clip (stop needs it)
  private pauseNext = false; // pause pressed in the gap before a clip starts

  // Live-adjustable playback params.
  // Default playback rate — slightly under 1.0 reads as a relaxed, natural
  // speaking pace (the raw Piper clip alone felt rushed). Live-adjustable
  // 0.75–1.5 via the Speed slider.
  private rate = 0.9;
  private volume = 1;

  private listeners = new Set<Listener>();

  isMuted() {
    return this.muted;
  }
  isSpeaking() {
    return this.speaking;
  }
  isFetching() {
    return this.fetching;
  }
  getAmplitude() {
    return this.amplitude;
  }
  getSpeakingText() {
    return this.speakingText;
  }
  getRate() {
    return this.rate;
  }
  getVolume() {
    return this.volume;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const l of this.listeners) l();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stop();
    this.emit();
  }

  setRate(rate: number) {
    this.rate = Math.min(1.5, Math.max(0.75, rate));
    if (this.audio) this.audio.playbackRate = this.rate;
    this.emit();
  }

  setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, volume));
    if (this.audio) this.audio.volume = this.volume;
    this.emit();
  }

  /**
   * Pre-create/resume the AudioContext. Browsers gate audio behind a user
   * gesture; calling this on the first pointer/key event means the first
   * speak() doesn't pay the context creation + resume cost.
   */
  warmUp() {
    this.ensureCtx();
    if (this.ctx?.state === 'suspended') void this.ctx.resume();
  }

  /** Speak the given text: synthesize it via /api/tts (local Piper voice) in
   *  sentence chunks and play them back to back. Interrupts any current
   *  playback. No-op if muted. */
  async speak(text: string): Promise<void> {
    if (this.muted || !text.trim()) return;
    const gen = ++this.generation;
    this.haltCurrent();
    this.queue = splitIntoSpeechChunks(stripMarkdown(text));
    if (this.queue.length === 0) return;
    this.speakingText = text.slice(0, 500);
    this.fetching = true;
    this.emit();
    await this.runQueue(gen);
  }

  /** Fetch + play chunks in order, prefetching one chunk ahead. Ends quietly
   *  on any failure — voice is best-effort and must never wedge the UI. */
  private async runQueue(gen: number): Promise<void> {
    let prefetched: string | null = null; // object URL for queue[i + 1]
    for (let i = 0; i < this.queue.length; i++) {
      if (gen !== this.generation) {
        this.revoke(prefetched);
        return;
      }
      const url: string | null =
        prefetched ??
        (await this.fetchChunkUrl(this.queue[i], gen).then((u) => {
          if (gen !== this.generation) {
            this.revoke(u);
            return null;
          }
          return u;
        }));
      if (!url) {
        // Chunk i failed to synthesize — if nothing ever played there may
        // still be a "generating" state to clear.
        this.finish();
        this.revoke(prefetched);
        return;
      }
      // First audio is about to exist: the wait-for-voice state is over.
      if (i === 0) {
        this.fetching = false;
        this.emit();
      }
      // Synthesize the NEXT chunk while this one plays.
      const next =
        i + 1 < this.queue.length
          ? this.fetchChunkUrl(this.queue[i + 1], gen).then((u) => {
              if (gen !== this.generation) {
                this.revoke(u);
                return null;
              }
              return u;
            })
          : Promise.resolve(null);
      const [nextUrl] = (await Promise.all([next, this.playClip(url, gen)])) as [
        string | null,
        void,
      ];
      if (gen !== this.generation) {
        this.revoke(nextUrl);
        return;
      }
      prefetched = nextUrl;
      if (!prefetched && i + 1 < this.queue.length) {
        // The prefetch failed — stop rather than stall mid-sentence-group.
        this.finish();
        return;
      }
    }
    this.finish();
  }

  /** POST /api/tts for one chunk; resolves to an object URL or null. */
  private async fetchChunkUrl(text: string, gen: number): Promise<string | null> {
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ text }),
      });
      if (!res.ok) return null; // 401 (no session) or TTS down — quiet no-op
      const blob = await res.blob();
      if (gen !== this.generation) return null;
      return URL.createObjectURL(blob);
    } catch {
      return null;
    }
  }

  /** Play one clip; resolves when it ends, errors, or is halted by stop(). */
  private playClip(url: string, gen: number): Promise<void> {
    return new Promise<void>((resolve) => {
      const audio = new Audio(url);
      audio.crossOrigin = 'anonymous';
      audio.playbackRate = this.rate;
      audio.volume = this.volume;
      this.audio = audio;
      this.currentUrl = url;

      this.connectAnalyser(audio);

      let settled = false;
      const settle = () => {
        if (settled) return;
        settled = true;
        this.currentSettle = null;
        resolve();
      };
      this.currentSettle = settle;

      audio.onplay = () => {
        // A stale clip (superseded by stop/new speak) must not flip state.
        if (gen !== this.generation) return;
        if (this.ctx?.state === 'suspended') void this.ctx.resume();
        this.speaking = true;
        this.emit();
        this.tick();
      };
      audio.onpause = () => {
        // A pause is only a state change if we're not also ending.
        if (this.speaking && !this.audio?.ended) {
          this.speaking = false;
          this.amplitude = 0;
          this.emit();
        }
      };
      audio.onended = () => {
        this.revoke(url);
        settle();
      };
      audio.onerror = () => {
        this.revoke(url);
        settle();
      };

      // A pause pressed in the gap before this clip: load it stalled; the
      // next resume() starts it.
      if (this.pauseNext) {
        this.pauseNext = false;
        return;
      }
      // play() may return a promise (browsers) or undefined (jsdom/older
      // engines) — normalise, and give up quietly if autoplay is blocked.
      void Promise.resolve(audio.play()).catch(() => {
        this.revoke(url);
        settle();
      });
    });
  }

  /** Lazy-init the shared Web Audio graph (needs a user gesture in browsers).
   *  Environments without Web Audio (tests, exotic browsers) still play the
   *  audio — only the amplitude-driven talk animation is skipped. */
  private ensureCtx() {
    if (!this.ctx && typeof window.AudioContext === 'function') {
      const ctx = new window.AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.connect(ctx.destination);
      this.ctx = ctx;
      this.analyser = analyser;
      this.buf = new Float32Array(analyser.fftSize);
    }
  }

  private connectAnalyser(audio: HTMLAudioElement) {
    this.ensureCtx();
    if (!this.ctx || !this.analyser) return;
    // A MediaElementSource can only be created once per element; we recreate
    // the element each clip so this is safe. Drop the finished clip's node so
    // sources don't accumulate across a long conversation.
    this.source?.disconnect();
    this.source = this.ctx.createMediaElementSource(audio);
    this.source.connect(this.analyser);
  }

  private revoke(url: string | null) {
    if (url) URL.revokeObjectURL(url);
    if (url === this.currentUrl) this.currentUrl = null;
  }

  /** Pause the current clip. Pressed in the gap between clips, the next clip
   *  loads pre-paused instead. */
  pause() {
    if (this.audio && !this.audio.paused) {
      this.audio.pause();
    } else if (this.speaking || this.fetching) {
      this.pauseNext = true;
    }
  }

  /** Resume a paused clip (including one staged but not yet started). */
  resume() {
    this.pauseNext = false;
    if (this.audio && this.audio.paused && !this.audio.ended) {
      void this.audio.play().catch(() => {});
    }
  }

  /** Is the current clip paused (vs playing or stopped)? */
  isPaused() {
    return !!this.audio && this.audio.paused && !this.audio.ended;
  }

  stop() {
    ++this.generation; // invalidates any in-flight synthesis of this utterance
    const wasActive = this.speaking || this.fetching;
    this.haltCurrent();
    this.queue = [];
    this.speakingText = '';
    if (wasActive) this.emit();
  }

  /** Interrupt the playing clip and drop its resources (keeps generation). */
  private haltCurrent() {
    this.pauseNext = false;
    if (this.currentSettle) {
      const settle = this.currentSettle;
      // Detach handlers BEFORE clearing src: setting src='' fires an async
      // error event on the old element, and its onerror would otherwise
      // clobber the state of whatever clip plays next.
      if (this.audio) {
        this.audio.onplay = null;
        this.audio.onpause = null;
        this.audio.onended = null;
        this.audio.onerror = null;
        this.audio.pause();
        this.audio.src = '';
      }
      settle();
    }
    this.audio = null;
    this.revoke(this.currentUrl);
    this.speaking = false;
    this.fetching = false;
    this.amplitude = 0;
  }

  private finish() {
    this.speaking = false;
    this.fetching = false;
    this.amplitude = 0;
    this.speakingText = '';
    this.audio = null;
    this.currentUrl = null;
    this.queue = [];
    this.emit();
  }

  /** rAF loop: sample amplitude while speaking. */
  private tick = () => {
    if (!this.speaking || !this.analyser || !this.buf) return;
    this.analyser.getFloatTimeDomainData(this.buf);
    let sum = 0;
    for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
    const rms = Math.sqrt(sum / this.buf.length);
    // Smooth so the head bob doesn't jitter on every sample.
    this.amplitude = this.amplitude * 0.6 + Math.min(rms * 3, 1) * 0.4;
    this.emit();
    if (this.speaking) requestAnimationFrame(this.tick);
  };
}

/** Singleton — one audio graph for the whole app. */
export const voice = new VoiceManager();
