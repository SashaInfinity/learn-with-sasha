/**
 * Gamification routes — profile, event awards, leaderboards, reward shop.
 * All authenticated. The client reports event facts; XP math and duplicate
 * protection live in lib/gamify.ts (see there for the rules).
 */
import { z } from 'zod';
import { asyncRouter } from '../lib/async-router.js';
import { requireAuth } from '../lib/auth.js';
import { awardEvent, getGamification, getLeaderboard, unlockReward } from '../lib/gamify.js';

export const gamificationRouter = asyncRouter();
gamificationRouter.use(requireAuth);

/** Whitelisted game ids — anything else is rejected before it can earn XP. */
const GAME_IDS = new Set(['fraction-match', 'number-line', 'quick-fire', 'equation-match', 'shape-snap']);

gamificationRouter.get('/', async (req, res) => {
  const profile = await getGamification(req.user!.id);
  res.json({ profile });
});

const AwardSchema = z
  .object({
    kind: z.enum(['quiz', 'game']),
    /** Caller-scoped subject of the award, e.g. "quiz:q3f9k1" or the game id. */
    subject: z.string().min(1).max(120).regex(/^[a-z0-9:-]+$/i),
    score: z.number().int().min(0),
    total: z.number().int().min(0),
    gameId: z.string().max(60).optional(),
  })
  .refine((v) => v.kind !== 'game' || (v.gameId !== undefined && GAME_IDS.has(v.gameId)), {
    message: 'Unknown game',
  });

gamificationRouter.post('/award', async (req, res) => {
  const parsed = AwardSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid award request', details: parsed.error.flatten() });
    return;
  }
  const { kind, score, total, gameId } = parsed.data;
  // The subject namespace comes from the kind, never the client string.
  const refKey = kind === 'game' ? `game:${gameId}` : `quiz:${parsed.data.subject}`;
  const result = await awardEvent(req.user!.id, { kind, refKey, score, total, gameId });
  const profile = await getGamification(req.user!.id);
  res.json({ result, profile });
});

gamificationRouter.get('/leaderboard', async (req, res) => {
  const range = z.enum(['daily', 'weekly', 'all']).safeParse(req.query.range ?? 'all');
  if (!range.success) {
    res.status(400).json({ error: 'Invalid range' });
    return;
  }
  const board = await getLeaderboard(req.user!.id, range.data);
  res.json({ range: range.data, ...board });
});

const UnlockSchema = z.object({ rewardId: z.string().min(1).max(60) });

gamificationRouter.post('/rewards/unlock', async (req, res) => {
  const parsed = UnlockSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reward' });
    return;
  }
  const result = await unlockReward(req.user!.id, parsed.data.rewardId);
  if (!result.ok) {
    res.status(409).json({ error: result.error });
    return;
  }
  const profile = await getGamification(req.user!.id);
  res.json({ coins: result.coins, newBadges: result.newBadges, profile });
});
