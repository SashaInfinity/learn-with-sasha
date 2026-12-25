/**
 * GamificationContext — celebration sequencing (the decision core of the
 * client award flow).
 *
 * celebrationsFor turns an award result into the ordered celebration queue:
 * XP first, then the streak note, mission bonuses, badge unlocks, and the
 * level-up finale. Duplicates celebrate nothing. The React glue (profile
 * merge, queue playback) is covered by the E2E flow.
 */
import { describe, expect, it } from 'vitest';
import { celebrationsFor } from '../GamificationContext';
import type { AwardResult } from '../../lib/gamification-types';

const result = (patch: Partial<AwardResult> = {}): AwardResult => ({
  xpAwarded: 21,
  coinsAwarded: 2,
  newBadges: ['game_master'],
  levelUp: { from: 2, to: 3 },
  missionsCompleted: ['m_games'],
  streak: { count: 2, best: 2, extended: true },
  duplicate: false,
  ...patch,
});

describe('celebrationsFor', () => {
  it('plays the full story in order: xp → streak → mission → badge → level-up', () => {
    const kinds = celebrationsFor(result(), 'Fraction Match — 5/5').map((c) => c.kind);
    expect(kinds).toEqual(['xp', 'streak', 'mission', 'badge', 'levelUp']);
  });

  it('carries the label on the xp toast', () => {
    const [first] = celebrationsFor(result(), 'Quick Fire — 12/14');
    expect(first).toEqual({ kind: 'xp', xp: 21, label: 'Quick Fire — 12/14' });
  });

  it('skips absent moments', () => {
    const kinds = celebrationsFor(
      result({
        newBadges: [],
        levelUp: null,
        missionsCompleted: [],
        streak: { count: 1, best: 1, extended: false },
      }),
      'x',
    ).map((c) => c.kind);
    expect(kinds).toEqual(['xp']);
  });

  it('skips the xp toast when the award added no XP (e.g. mission-only bonus)', () => {
    const kinds = celebrationsFor(
      result({ xpAwarded: 0, newBadges: [], levelUp: null }),
      'x',
    ).map((c) => c.kind);
    expect(kinds).toEqual(['streak', 'mission']);
  });

  it('celebrates nothing for a duplicate (server no-op)', () => {
    expect(celebrationsFor(result({ duplicate: true }), 'x')).toEqual([]);
  });
});
