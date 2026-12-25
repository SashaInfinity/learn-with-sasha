/**
 * HeroSpeechBubble — the small dialogue box above Sasha's head on the landing
 * page. Visible only while she is actually speaking (or the clip is being
 * generated); shows the exact text being spoken and disappears by itself when
 * playback ends. Orange-and-white themed, sized to the text, clamped so long
 * replies can never balloon it.
 *
 * Positioning: the bubble rides 14px above the anchor box (her head zone) —
 * but on short viewports that would push it under the fixed header, so its
 * top edge is clamped to just below the header. When clamping bites, the
 * bubble first widens (fewer lines → shorter) and re-fits, keeping as close
 * to her head as the header allows. Resolved imperatively in a layout effect
 * so there is no flash of a mis-positioned bubble.
 */
import { useLayoutEffect, useRef } from 'react';
import { useVoice } from '../context/VoiceContext';

/** Breathing room required between the bubble and the header. */
const HEADER_MARGIN = 12;
/** Preferred gap between the bubble and Sasha's head. */
const HEAD_GAP = 14;
/** Wider cap applied only when clamped, so the text reflows shorter. */
const WIDE_MAX = 'min(320px, 82vw)';

export default function HeroSpeechBubble() {
  const { isSpeaking, isFetching, speakingText, muted } = useVoice();
  const active = !muted && (isSpeaking || isFetching) && !!speakingText;
  const ref = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!active) return;
    const el = ref.current;
    const wrapper = el?.parentElement;
    if (!el || !wrapper) return;

    const headerH =
      parseFloat(
        getComputedStyle(document.documentElement)
          .getPropertyValue('--lws-header-h')
          .trim(),
      ) || 64;
    const minTop = headerH + HEADER_MARGIN;

    const fit = () => {
      const w = wrapper.getBoundingClientRect();
      const h = el.offsetHeight;
      // Where the bubble's bottom edge wants to be (page coords): above her
      // head. If that would invade the header, push it down to the minimum.
      let targetBottom = w.top - HEAD_GAP;
      const clamped = targetBottom - h < minTop;
      if (clamped) targetBottom = minTop + h;
      el.style.bottom = `${w.bottom - targetBottom}px`;
      return clamped;
    };

    // Pass 1 at the normal width; if the header forced a shift, widen so the
    // text wraps onto fewer lines and re-fit with the shorter height.
    el.style.maxWidth = '';
    if (fit()) {
      el.style.maxWidth = WIDE_MAX;
      fit();
    }

    const onResize = () => {
      el.style.maxWidth = '';
      if (fit()) {
        el.style.maxWidth = WIDE_MAX;
        fit();
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [active, speakingText]);

  if (!active) return null;
  return (
    <div ref={ref} className="lws-hero-speech" role="status" aria-live="polite">
      {speakingText}
    </div>
  );
}
