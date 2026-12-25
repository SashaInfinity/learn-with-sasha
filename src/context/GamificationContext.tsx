/**
 * GamificationContext — the client half of the gamification engine.
 *
 * Loads the student's profile (XP, level, coins, streak, badges, missions,
 * adaptive game ratings) and exposes `award()` which reports learning events
 * to the server, merges the authoritative response, and queues celebrations
 * (XP toast → badge popup → level-up overlay) that <Celebrations /> plays
 * in order. The lesson event is awarded server-side inside POST /api/lesson,
 * so on lesson completion the context just refetches the profile.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import { useVoice } from './VoiceContext';
import type { AwardResult, GamificationProfile } from '../lib/gamification-types';
import {
  applyTheme,
  loadEquipped,
  saveEquipped,
  type Equipped,
} from '../lib/gamification';
import { CelebrationCard } from '../components/gamification/Celebrations';

export type Celebration =
  | { kind: 'xp'; xp: number; label: string }
  | { kind: 'coins'; coins: number }
  | { kind: 'badge'; badgeId: string }
  | { kind: 'levelUp'; from: number; to: number }
  | { kind: 'mission'; missionId: string }
  | { kind: 'streak'; count: number };

/**
 * Celebration sequence for an award result — story order: the XP lands
 * first, then the streak note, mission bonuses, badge unlocks, and the
 * level-up finale. Duplicates award nothing and celebrate nothing.
 */
export function celebrationsFor(result: AwardResult, label: string): Celebration[] {
  if (result.duplicate) return [];
  const queue: Celebration[] = [];
  if (result.xpAwarded > 0) queue.push({ kind: 'xp', xp: result.xpAwarded, label });
  if (result.streak.extended) queue.push({ kind: 'streak', count: result.streak.count });
  for (const m of result.missionsCompleted) queue.push({ kind: 'mission', missionId: m });
  for (const b of result.newBadges) queue.push({ kind: 'badge', badgeId: b });
  if (result.levelUp)
    queue.push({ kind: 'levelUp', from: result.levelUp.from, to: result.levelUp.to });
  return queue;
}

interface GamificationContextValue {
  profile: GamificationProfile | null;
  loading: boolean;
  /** Report a quiz/game event; queues celebrations for anything it triggers. */
  award: (args: {
    kind: 'quiz' | 'game';
    subject: string;
    score: number;
    total: number;
    gameId?: string;
    label?: string;
  }) => Promise<void>;
  /** Refresh after a server-side award (e.g. a generated lesson). */
  refresh: () => Promise<void>;
  /** Reward shop: unlock + equip. */
  unlock: (rewardId: string) => Promise<void>;
  equip: (e: Partial<Equipped>) => void;
  equipped: Equipped;
  /** Skill rating (0..3) for a game, adapted by past performance. */
  skillFor: (gameId: string) => number;
}

const GamificationContext = createContext<GamificationContextValue | undefined>(
  undefined,
);

export function GamificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { setMood } = useVoice();
  const [profile, setProfile] = useState<GamificationProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [equipped, setEquipped] = useState<Equipped>(() => loadEquipped());
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const nextId = useRef(1);

  // Apply the equipped theme whenever it changes (and once on mount).
  useEffect(() => {
    applyTheme(equipped.theme);
  }, [equipped.theme]);

  const enqueue = useCallback((items: Celebration[]) => {
    if (!items.length) return;
    const withIds = items.map((c) => ({ ...c, id: nextId.current++ })) as Celebration[];
    setCelebrations((prev) => [...prev, ...withIds]);
  }, []);

  const dequeue = useCallback(() => {
    setCelebrations((prev) => prev.slice(1));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { profile: p } = await api.getGamification();
      setProfile(p);
    } catch {
      /* offline — keep the last known profile */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setLoading(false);
      return;
    }
    void refresh();
  }, [user, refresh]);

  const award = useCallback<GamificationContextValue['award']>(
    async (args) => {
      try {
        const { result, profile: p } = await api.awardGamification({
          kind: args.kind,
          subject: args.subject,
          score: args.score,
          total: args.total,
          gameId: args.gameId,
        });
        setProfile(p);
        enqueue(celebrationsFor(result, args.label ?? 'Nice work'));
        // Sasha reacts to the win.
        setMood('celebrate');
        window.setTimeout(() => setMood('idle'), 1400);
      } catch {
        /* awards are best-effort — never block the learning flow */
      }
    },
    [enqueue, setMood],
  );

  const unlock = useCallback(
    async (rewardId: string) => {
      const { coins, newBadges, profile: p } = await api.unlockReward(rewardId);
      setProfile(p);
      const queue: Celebration[] = [{ kind: 'coins', coins }];
      for (const b of newBadges) queue.push({ kind: 'badge', badgeId: b });
      enqueue(queue);
    },
    [enqueue],
  );

  const equip = useCallback((patch: Partial<Equipped>) => {
    setEquipped((prev) => {
      const next = { ...prev, ...patch };
      saveEquipped(next);
      return next;
    });
  }, []);

  const skillFor = useCallback(
    (gameId: string) => profile?.gameSkill?.[gameId] ?? 1,
    [profile],
  );

  const value = useMemo<GamificationContextValue>(
    () => ({
      profile,
      loading,
      award,
      refresh,
      unlock,
      equip,
      equipped,
      skillFor,
    }),
    [profile, loading, award, refresh, unlock, equip, equipped, skillFor],
  );

  return (
    <GamificationContext.Provider value={value}>
      {children}
      <CelebrationQueue celebrations={celebrations} onDone={dequeue} />
    </GamificationContext.Provider>
  );
}

/**
 * CelebrationQueue — plays celebrations one at a time so a single win that
 * triggers XP + badge + level-up reads as a story, not a pile of popups.
 * Rendered by the provider; timing lives here, visuals in Celebrations.tsx.
 */
function CelebrationQueue({
  celebrations,
  onDone,
}: {
  celebrations: Celebration[];
  onDone: () => void;
}) {
  const current = celebrations[0];
  useEffect(() => {
    if (!current) return;
    const ms =
      current.kind === 'xp'
        ? 2400
        : current.kind === 'coins'
          ? 2000
          : current.kind === 'streak'
            ? 2400
            : current.kind === 'mission'
              ? 2600
              : current.kind === 'badge'
                ? 3600
                : 4200; // level-up finale
    const t = window.setTimeout(onDone, ms);
    return () => window.clearTimeout(t);
  }, [current, onDone]);
  if (!current) return null;
  return <CelebrationCard c={current} />;
}

export function useGamification(): GamificationContextValue {
  const ctx = useContext(GamificationContext);
  if (!ctx) throw new Error('useGamification must be used within <GamificationProvider>');
  return ctx;
}
