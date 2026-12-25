/**
 * Celebrations — the visual layer for gamification moments.
 *
 * The context plays one celebration at a time (see GamificationContext);
 * this file renders each kind: a compact +XP toast, a streak flame, a
 * mission-complete banner, a badge-unlock card, a coin award, and the
 * level-up finale. Confetti/burst effects are pure CSS and respect
 * prefers-reduced-motion; the equipped celebration style (confetti /
 * stars / fireworks, unlocked in the reward shop) changes the burst.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Celebration } from '../../context/GamificationContext';
import { useGamification } from '../../context/GamificationContext';
import { badgeMeta, levelTitle, MISSION_META, rewardMeta } from '../../lib/gamification';

const CONFETTI_COLORS = [
  '#ff8a00',
  '#ffd166',
  '#06d6a0',
  '#118ab2',
  '#ef476f',
  '#8b5cf6',
];

/** Deterministic burst bits — plain CSS animation, no canvas. */
function Burst({ variant }: { variant: 'confetti' | 'stars' | 'fireworks' }) {
  const bits = useMemo(() => {
    const count = variant === 'fireworks' ? 26 : variant === 'stars' ? 18 : 22;
    return Array.from({ length: count }, (_, i) => {
      const angle = (360 / count) * i + Math.random() * 14;
      const dist = 90 + Math.random() * 110;
      const delay = Math.random() * 0.25;
      const size = 6 + Math.random() * 6;
      const color =
        variant === 'stars'
          ? '#ffd166'
          : CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      return {
        left: `${44 + Math.random() * 12}%`,
        top: `${38 + Math.random() * 16}%`,
        color,
        delay: `${delay}s`,
        duration: `${0.9 + Math.random() * 0.7}s`,
        x: `${Math.cos((angle * Math.PI) / 180) * dist}px`,
        y: `${Math.sin((angle * Math.PI) / 180) * dist}px`,
        size: variant === 'stars' ? size + 3 : size,
        round: variant === 'stars' || Math.random() > 0.5,
      };
    });
  }, [variant]);

  return (
    <div className="lws-celebrate-burst" aria-hidden>
      {bits.map((b, i) => (
        <span
          key={i}
          className={`lws-celebrate-bit ${b.round ? 'round' : ''}`}
          style={
            {
              left: b.left,
              top: b.top,
              width: b.size,
              height: b.size,
              background: b.color,
              animationDelay: b.delay,
              animationDuration: b.duration,
              '--bit-x': b.x,
              '--bit-y': b.y,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

/** The equipped celebration variant for big moments (badge / level-up). */
function useBurstVariant(): 'confetti' | 'stars' | 'fireworks' | null {
  const { equipped } = useGamification();
  const id = equipped.celebration;
  return useMemo(() => {
    if (!id) return 'confetti'; // default modest burst
    const meta = rewardMeta(id);
    if (!meta) return 'confetti';
    if (id === 'c_stars') return 'stars';
    if (id === 'c_fireworks') return 'fireworks';
    return 'confetti';
  }, [id]);
}

export function CelebrationCard({ c }: { c: Celebration }) {
  const [reduced, setReduced] = useState(false);
  const liveRef = useRef<HTMLDivElement | null>(null);
  const burst = useBurstVariant();

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  // Announce every celebration politely to screen readers.
  useEffect(() => {
    liveRef.current?.focus?.();
  }, [c]);

  let body: React.ReactNode = null;
  let big = false;

  if (c.kind === 'xp') {
    body = (
      <div className="lws-celebrate-toast">
        <span className="lws-celebrate-xp">+{c.xp} XP</span>
        <span className="lws-celebrate-label">{c.label}</span>
      </div>
    );
  } else if (c.kind === 'coins') {
    body = (
      <div className="lws-celebrate-toast">
        <span className="lws-celebrate-xp coin">🪙 Reward unlocked</span>
        <span className="lws-celebrate-label">Unlocked with {c.coins} coins left</span>
      </div>
    );
  } else if (c.kind === 'streak') {
    body = (
      <div className="lws-celebrate-toast streak">
        <span className="lws-celebrate-xp">🔥 {c.count}-day streak</span>
        <span className="lws-celebrate-label">Keep it alive tomorrow!</span>
      </div>
    );
  } else if (c.kind === 'mission') {
    const meta = MISSION_META[c.missionId];
    body = (
      <div className="lws-celebrate-toast mission">
        <span className="lws-celebrate-xp">{meta?.icon ?? '✅'} Mission complete</span>
        <span className="lws-celebrate-label">
          {meta?.title ?? c.missionId} — bonus XP added
        </span>
      </div>
    );
  } else if (c.kind === 'badge') {
    const meta = badgeMeta(c.badgeId);
    big = true;
    body = (
      <div
        className={`lws-celebrate-card tier-${meta.tier}`}
        role="dialog"
        aria-label={`Badge unlocked: ${meta.title}`}
      >
        <p className="lws-celebrate-kicker">Badge unlocked</p>
        <span className="lws-celebrate-badge-icon" aria-hidden>
          {meta.icon}
        </span>
        <p className="lws-celebrate-title">{meta.title}</p>
        <p className="lws-celebrate-desc">{meta.description}</p>
      </div>
    );
  } else if (c.kind === 'levelUp') {
    big = true;
    body = (
      <div
        className="lws-celebrate-card levelup"
        role="dialog"
        aria-label={`Level up: level ${c.to}`}
      >
        <p className="lws-celebrate-kicker">Level up!</p>
        <p className="lws-celebrate-level">
          <span className="lws-celebrate-level-from">L{c.from}</span>
          <span className="lws-celebrate-level-arrow" aria-hidden>
            →
          </span>
          <span className="lws-celebrate-level-to">L{c.to}</span>
        </p>
        <p className="lws-celebrate-title">{levelTitle(c.to)}</p>
        <div className="lws-celebrate-ring" aria-hidden>
          <span>{c.to}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`lws-celebrate ${big ? 'lws-celebrate-big' : 'lws-celebrate-corner'} ${
        reduced ? 'lws-celebrate-reduced' : ''
      }`}
      ref={liveRef}
      tabIndex={-1}
      role="status"
      aria-live="polite"
    >
      {body}
      {big && !reduced && burst && <Burst variant={burst} />}
    </div>
  );
}
