/**
 * ProgressDashboard — the gamification home.
 *
 * One modal, five tabs:
 *   Overview    level ring, XP, coins, streak, core stats, concept mastery,
 *               personalized recommendations
 *   Badges      the full catalogue — earned shine, locked ones show their goal
 *   Missions    today's three daily goals with progress bars
 *   Leaderboard daily / weekly / all-time rankings (fetched per range)
 *   Rewards     the coin shop — unlock avatars, themes, celebration styles,
 *               and equip what's unlocked
 *
 * Everything reads from the GamificationContext; writes go through the
 * server (awards/unlocks) so refreshes always show the persisted truth.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Modal from '../Modal';
import { useGamification } from '../../context/GamificationContext';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import type { LeaderboardResponse } from '../../lib/gamification-types';
import {
  BADGE_META,
  MISSION_META,
  REWARD_META,
  levelTitle,
  buildRecommendations,
  type ConceptStat,
} from '../../lib/gamification';
import { getConceptStats } from '../../lib/quizResults';
import { MedalIcon } from '../IconComponents';

type Tab = 'overview' | 'badges' | 'missions' | 'leaderboard' | 'rewards';

const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'badges', label: 'Badges' },
  { id: 'missions', label: 'Missions' },
  { id: 'leaderboard', label: 'Leaderboard' },
  { id: 'rewards', label: 'Rewards' },
];

/** Circular level progress ring (SVG). */
function LevelRing({
  level,
  intoLevel,
  levelSpan,
}: {
  level: number;
  intoLevel: number;
  levelSpan: number;
}) {
  const pct = Math.max(0, Math.min(1, levelSpan > 0 ? intoLevel / levelSpan : 0));
  const R = 44;
  const C = 2 * Math.PI * R;
  return (
    <div
      className="lws-dash-ring"
      role="img"
      aria-label={`Level ${level}, ${Math.round(pct * 100)}% to next level`}
    >
      <svg viewBox="0 0 100 100" width="112" height="112">
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--lws-primary-soft-line, #ffd9b0)"
          strokeWidth="9"
        />
        <circle
          cx="50"
          cy="50"
          r={R}
          fill="none"
          stroke="var(--lws-primary, #ff8a00)"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - pct)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="lws-dash-ring-num">{level}</span>
    </div>
  );
}

function StatTile({
  icon,
  value,
  label,
}: {
  icon: string;
  value: string | number;
  label: string;
}) {
  return (
    <div className="lws-dash-stat">
      <span className="lws-dash-stat-icon" aria-hidden>
        {icon}
      </span>
      <span className="lws-dash-stat-value">{value}</span>
      <span className="lws-dash-stat-label">{label}</span>
    </div>
  );
}

function Overview({ onOpenGame }: { onOpenGame: (gameId: string) => void }) {
  const { profile } = useGamification();
  const conceptStats = useMemo<ConceptStat[]>(() => {
    const raw = getConceptStats();
    return Object.entries(raw)
      .filter(([concept]) => concept !== 'general')
      .map(([concept, t]) => ({
        concept,
        correct: t.correct,
        total: t.total,
        accuracy: t.total > 0 ? t.correct / t.total : 0,
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, []);

  if (!profile) return <p className="lws-dash-loading">Loading your progress…</p>;

  const recs = buildRecommendations(conceptStats, {
    games: profile.stats.games,
    quizzes: profile.stats.quizzes,
    lessons: profile.stats.lessons,
  });
  const accuracy =
    profile.stats.quizAnswers > 0
      ? Math.round((profile.stats.correctAnswers / profile.stats.quizAnswers) * 100)
      : null;

  return (
    <div className="lws-dash-overview">
      <section className="lws-dash-hero">
        <LevelRing
          level={profile.level}
          intoLevel={profile.intoLevel}
          levelSpan={profile.levelSpan}
        />
        <div className="lws-dash-hero-info">
          <p className="lws-dash-level-title">{levelTitle(profile.level)}</p>
          <p className="lws-dash-xp">
            <strong>{profile.xp.toLocaleString()}</strong> XP
            <span className="lws-dash-xp-next">
              {' '}
              · {Math.max(0, profile.levelSpan - profile.intoLevel)} XP to level{' '}
              {profile.level + 1}
            </span>
          </p>
          <div className="lws-dash-chips">
            <span className="lws-dash-chip coins">🪙 {profile.coins}</span>
            <span className="lws-dash-chip streak">🔥 {profile.streak}-day streak</span>
            {profile.bestStreak > profile.streak && (
              <span className="lws-dash-chip muted">best {profile.bestStreak}</span>
            )}
          </div>
        </div>
      </section>

      <section className="lws-dash-stats">
        <StatTile icon="📘" value={profile.stats.lessons} label="Lessons" />
        <StatTile icon="✏️" value={profile.stats.quizzes} label="Quizzes" />
        <StatTile
          icon="🎯"
          value={accuracy === null ? '—' : `${accuracy}%`}
          label="Accuracy"
        />
        <StatTile icon="🎮" value={profile.stats.games} label="Games" />
        <StatTile
          icon="💯"
          value={profile.stats.perfectQuizzes}
          label="Perfect quizzes"
        />
        <StatTile icon="🏅" value={profile.badges.length} label="Badges" />
      </section>

      {conceptStats.length > 0 && (
        <section className="lws-dash-section">
          <h4 className="lws-dash-h">Concept mastery</h4>
          <div className="lws-dash-concepts">
            {conceptStats.map((c) => (
              <div key={c.concept} className="lws-dash-concept">
                <span className="lws-dash-concept-name" title={c.concept}>
                  {c.concept}
                </span>
                <span className="lws-dash-concept-bar" aria-hidden>
                  <span
                    className={
                      c.accuracy >= 0.7 ? 'ok' : c.accuracy >= 0.5 ? 'mid' : 'low'
                    }
                    style={{ width: `${Math.max(4, Math.round(c.accuracy * 100))}%` }}
                  />
                </span>
                <span className="lws-dash-concept-pct">
                  {Math.round(c.accuracy * 100)}%
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {recs.length > 0 && (
        <section className="lws-dash-section">
          <h4 className="lws-dash-h">Recommended for you</h4>
          <div className="lws-dash-recs">
            {recs.map((r) => {
              const gameToOpen = r.action.type === 'game' ? r.action.gameId : null;
              return (
                <div key={r.id} className="lws-dash-rec">
                  <div className="min-w-0">
                    <p className="lws-dash-rec-title">{r.title}</p>
                    <p className="lws-dash-rec-detail">{r.detail}</p>
                  </div>
                  {gameToOpen !== null ? (
                    <button
                      type="button"
                      className="lws-btn lws-btn-secondary lws-btn-sm shrink-0"
                      onClick={() => onOpenGame(gameToOpen)}
                    >
                      Play
                    </button>
                  ) : (
                    <span className="lws-dash-rec-hint shrink-0">ask Sasha</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}

function BadgesTab() {
  const { profile } = useGamification();
  const earned = useMemo(
    () => new Set(profile?.badges.map((b) => b.id) ?? []),
    [profile],
  );
  return (
    <div className="lws-dash-badges" data-testid="badges-grid">
      <p className="lws-dash-tabsub">
        {earned.size} of {BADGE_META.length} earned — one-time achievements, yours
        forever.
      </p>
      <div className="lws-dash-badge-grid">
        {BADGE_META.map((b) => {
          const has = earned.has(b.id);
          return (
            <div
              key={b.id}
              className={`lws-badge tier-${b.tier} ${has ? 'earned' : 'locked'}`}
            >
              <span className="lws-badge-icon" aria-hidden>
                {b.icon}
              </span>
              <span className="lws-badge-title">{b.title}</span>
              <span className="lws-badge-desc">{b.description}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MissionsTab() {
  const { profile } = useGamification();
  if (!profile) return <p className="lws-dash-loading">Loading missions…</p>;
  return (
    <div className="lws-dash-missions" data-testid="missions-list">
      <p className="lws-dash-tabsub">
        Today's goals — fresh board every day, bonus XP for each.
      </p>
      {profile.missions.map((m) => {
        const meta = MISSION_META[m.id] ?? { title: m.id, hint: '', icon: '✅' };
        const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
        return (
          <div key={m.id} className={`lws-mission ${m.done ? 'done' : ''}`}>
            <span className="lws-mission-icon" aria-hidden>
              {meta.icon}
            </span>
            <div className="lws-mission-body">
              <p className="lws-mission-title">
                {meta.title}
                <span className="lws-mission-xp">+{m.xp} XP</span>
              </p>
              <p className="lws-mission-hint">{meta.hint}</p>
              <div
                className="lws-mission-bar"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={meta.title}
              >
                <span style={{ width: `${Math.max(3, pct)}%` }} />
              </div>
            </div>
            <span className={`lws-mission-count ${m.done ? 'done' : ''}`}>
              {m.done ? '✓' : `${m.progress}/${m.target}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function LeaderboardTab() {
  const { user } = useAuth();
  const [range, setRange] = useState<'daily' | 'weekly' | 'all'>('all');
  const [board, setBoard] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .getLeaderboard(range)
      .then((b) => !cancelled && setBoard(b))
      .catch(() => !cancelled && setError('Could not load the leaderboard.'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [range]);

  return (
    <div className="lws-dash-leaderboard" data-testid="leaderboard">
      <div className="lws-dash-segtabs" role="tablist" aria-label="Leaderboard range">
        {(['daily', 'weekly', 'all'] as const).map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={range === r}
            className={`lws-dash-segtab ${range === r ? 'active' : ''}`}
            onClick={() => setRange(r)}
          >
            {r === 'daily' ? 'Today' : r === 'weekly' ? 'This week' : 'All time'}
          </button>
        ))}
      </div>
      {loading && <p className="lws-dash-loading">Ranking the learners…</p>}
      {error && <p className="lws-dash-loading">{error}</p>}
      {board && board.entries.length === 0 && (
        <p className="lws-dash-loading">No scores in this range yet — be the first!</p>
      )}
      {board && board.entries.length > 0 && (
        <ol className="lws-lb-list">
          {board.entries.map((e) => (
            <li
              key={e.userId}
              className={`lws-lb-row ${e.userId === user?.id ? 'you' : ''} rank-${e.rank}`}
            >
              <span className="lws-lb-rank" aria-hidden>
                {e.rank === 1
                  ? '🥇'
                  : e.rank === 2
                    ? '🥈'
                    : e.rank === 3
                      ? '🥉'
                      : `#${e.rank}`}
              </span>
              <span className="lws-lb-name">
                {e.name}
                {e.userId === user?.id && <span className="lws-lb-you">you</span>}
              </span>
              <span className="lws-lb-xp">{e.xp.toLocaleString()} XP</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function RewardsTab() {
  const { profile, unlock, equip, equipped } = useGamification();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const owned = useMemo(() => new Set(profile?.rewards ?? []), [profile]);

  const tryUnlock = useCallback(
    async (id: string) => {
      setError(null);
      setBusy(id);
      try {
        await unlock(id);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not unlock');
      } finally {
        setBusy(null);
      }
    },
    [unlock],
  );

  const coins = profile?.coins ?? 0;
  const byType: Array<{
    type: 'avatar' | 'theme' | 'celebration';
    label: string;
    hint: string;
  }> = [
    { type: 'avatar', label: 'Avatars', hint: 'Shown on your profile pill' },
    { type: 'theme', label: 'Themes', hint: 'Recolour the whole app' },
    { type: 'celebration', label: 'Celebrations', hint: 'Big-win burst styles' },
  ];

  return (
    <div className="lws-dash-rewards" data-testid="rewards-shop">
      <p className="lws-dash-tabsub">
        🪙 <strong>{coins}</strong> coins — earn 1 per 10 XP. Unlocks are permanent; equip
        any you own.
      </p>
      {error && <p className="lws-dash-reward-error">{error}</p>}
      {byType.map(({ type, label, hint }) => (
        <section key={type} className="lws-dash-section">
          <h4 className="lws-dash-h">
            {label} <span className="lws-dash-h-hint">{hint}</span>
          </h4>
          <div className="lws-shop-grid">
            {REWARD_META.filter((r) => r.type === type).map((r) => {
              const has = owned.has(r.id);
              const isEquipped =
                (type === 'avatar' && equipped.avatar === r.id) ||
                (type === 'theme' && equipped.theme === r.id) ||
                (type === 'celebration' && equipped.celebration === r.id);
              const affordable = coins >= r.cost;
              return (
                <div
                  key={r.id}
                  className={`lws-shop-card ${has ? 'owned' : ''} ${isEquipped ? 'equipped' : ''}`}
                >
                  <span className="lws-shop-preview" aria-hidden>
                    {r.type === 'theme' ? (
                      <span
                        className="lws-shop-swatch"
                        style={{ background: r.preview }}
                      />
                    ) : (
                      r.preview
                    )}
                  </span>
                  <span className="lws-shop-title">{r.title}</span>
                  <span className="lws-shop-desc">{r.description}</span>
                  {has ? (
                    <button
                      type="button"
                      className={`lws-btn lws-btn-sm ${isEquipped ? 'lws-btn-secondary' : 'lws-btn-primary'}`}
                      onClick={() =>
                        equip(
                          type === 'avatar'
                            ? { avatar: isEquipped ? null : r.id }
                            : type === 'theme'
                              ? { theme: isEquipped ? null : r.id }
                              : { celebration: isEquipped ? null : r.id },
                        )
                      }
                    >
                      {isEquipped ? 'Unequip' : 'Equip'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="lws-btn lws-btn-primary lws-btn-sm"
                      disabled={!affordable || busy === r.id}
                      onClick={() => void tryUnlock(r.id)}
                    >
                      {busy === r.id ? 'Unlocking…' : `🪙 ${r.cost}`}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
      <p className="lws-shop-defaults">
        Default look: sparkle avatar · Sasha orange · confetti burst. Unequip any time.
      </p>
    </div>
  );
}

export default function ProgressDashboard({
  isOpen,
  onClose,
  onOpenGame,
}: {
  isOpen: boolean;
  onClose: () => void;
  /** Open a game (from recommendations) — closes the dashboard. */
  onOpenGame: (gameId: string) => void;
}) {
  const { profile } = useGamification();
  const [tab, setTab] = useState<Tab>('overview');
  const level = profile?.level;
  const title = level ? `Level ${level} · ${levelTitle(level)}` : 'Your progress';

  // Reset to the overview whenever the dashboard reopens.
  useEffect(() => {
    if (isOpen) setTab('overview');
  }, [isOpen]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title}>
      <div className="lws-dash" data-testid="progress-dashboard">
        <div className="lws-dash-tabs" role="tablist" aria-label="Progress sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              className={`lws-dash-tab ${tab === t.id ? 'active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
              {t.id === 'badges' && profile && (
                <span className="lws-dash-tab-count">{profile.badges.length}</span>
              )}
              {t.id === 'missions' &&
                profile &&
                profile.missions.some((m) => !m.done) && (
                  <span className="lws-dash-tab-dot" aria-label="missions available" />
                )}
            </button>
          ))}
        </div>
        <div className="lws-dash-body lws-scroll">
          {tab === 'overview' && <Overview onOpenGame={onOpenGame} />}
          {tab === 'badges' && <BadgesTab />}
          {tab === 'missions' && <MissionsTab />}
          {tab === 'leaderboard' && <LeaderboardTab />}
          {tab === 'rewards' && <RewardsTab />}
        </div>
      </div>
    </Modal>
  );
}

/** The compact toolbar pill — level, XP progress, streak — opens the dashboard. */
export function ProgressPill({ onClick }: { onClick: () => void }) {
  const { profile } = useGamification();
  const pct =
    profile && profile.levelSpan > 0
      ? Math.min(100, Math.round((profile.intoLevel / profile.levelSpan) * 100))
      : 0;
  return (
    <button
      type="button"
      className="lws-progress-pill"
      onClick={onClick}
      aria-label={`Progress: level ${profile?.level ?? 1}, ${profile?.xp ?? 0} XP, ${profile?.streak ?? 0} day streak. Open your dashboard.`}
      title="Your progress"
    >
      <MedalIcon width={15} height={15} />
      <span className="lws-progress-pill-level">L{profile?.level ?? 1}</span>
      <span className="lws-progress-pill-bar" aria-hidden>
        <span style={{ width: `${Math.max(6, pct)}%` }} />
      </span>
      <span className="lws-progress-pill-streak" title="day streak" aria-hidden>
        🔥{profile?.streak ?? 0}
      </span>
    </button>
  );
}
