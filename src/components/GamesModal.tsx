/**
 * GamesModal — the interactive-activities launcher (H5P-style shell).
 *
 * Shows the game catalogue; picking one runs it inside the modal with the
 * shared shell (back to menu, restart). Each run reports through the
 * gamification engine (XP, adaptive difficulty, missions, badges) and also
 * lands in the local results store so best scores show on the cards.
 * `initialGame` deep-links from the recommendations panel.
 */
import { useCallback, useEffect, useState } from 'react';
import Modal from './Modal';
import FractionMatch from '../games/FractionMatch';
import NumberLineGame from '../games/NumberLineGame';
import QuickFire from '../games/QuickFire';
import EquationMatch from '../games/EquationMatch';
import ShapeSnap from '../games/ShapeSnap';
import type { GameMeta } from '../games/types';
import { recordQuizAttempt, getQuizRecord, bestScore } from '../lib/quizResults';
import { useGamification } from '../context/GamificationContext';
import { difficultyLabel } from '../lib/gamification';
import {
  GraduationCapIcon,
  PieChartIcon,
  BoltIcon,
  EqualsIcon,
  ShapeIcon,
} from './IconComponents';

const GAMES: GameMeta[] = [
  {
    id: 'fraction-match',
    title: 'Fraction Match',
    description: 'Read a shaded pie chart and pick the matching fraction.',
    icon: 'pie',
    concepts: ['fractions', 'numerators', 'denominators', 'pie charts'],
    render: (props) => <FractionMatch {...props} />,
  },
  {
    id: 'number-line',
    title: 'Number Line Target',
    description: 'Tap where each fraction or decimal sits on the line.',
    icon: 'line',
    concepts: ['number lines', 'decimals', 'place value'],
    render: (props) => <NumberLineGame {...props} />,
  },
  {
    id: 'quick-fire',
    title: 'Quick Fire',
    description: 'Beat the clock in a 60-second mental-math sprint.',
    icon: 'bolt',
    concepts: ['addition', 'subtraction', 'multiplication', 'division', 'mental math'],
    render: (props) => <QuickFire {...props} />,
  },
  {
    id: 'equation-match',
    title: 'Equation Match',
    description: 'Pair each equation with its solution — algebra memory.',
    icon: 'equals',
    concepts: ['equations', 'algebra', 'variables', 'inverse operations'],
    render: (props) => <EquationMatch {...props} />,
  },
  {
    id: 'shape-snap',
    title: 'Shape Snap',
    description: 'Compute areas, perimeters and circumferences to scale.',
    icon: 'shape',
    concepts: ['geometry', 'area', 'perimeter', 'triangles', 'circles'],
    render: (props) => <ShapeSnap {...props} />,
  },
];

const GAME_ICONS: Record<GameMeta['icon'], (w: number, h: number) => React.ReactNode> = {
  pie: (w, h) => <PieChartIcon width={w} height={h} />,
  line: (w, h) => <GraduationCapIcon width={w} height={h} />,
  bolt: (w, h) => <BoltIcon width={w} height={h} />,
  equals: (w, h) => <EqualsIcon width={w} height={h} />,
  shape: (w, h) => <ShapeIcon width={w} height={h} />,
};

/** Stable pseudo-quiz keys so game results persist like quiz attempts. */
const gameKey = (id: string) => [{ question: `game:${id}`, options: ['—'], answer: 0 }];

interface GamesModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Deep-link: open this game directly (from recommendations). */
  initialGame?: string | null;
}

export default function GamesModal({ isOpen, onClose, initialGame }: GamesModalProps) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [runToken, setRunToken] = useState(0);
  const { award, skillFor } = useGamification();
  const active = GAMES.find((g) => g.id === activeId) ?? null;

  // Deep-link from recommendations (one-shot per open).
  useEffect(() => {
    if (isOpen && initialGame) {
      setActiveId(initialGame);
      setRunToken((t) => t + 1);
    }
    if (!isOpen) setActiveId(null);
  }, [isOpen, initialGame]);

  const handleComplete = useCallback(
    (score: number, total: number) => {
      if (!active) return;
      const questions = gameKey(active.id);
      recordQuizAttempt(questions, score, total);
      // Report to the gamification engine (XP, missions, adaptive rating).
      void award({
        kind: 'game',
        subject: active.id,
        score,
        total,
        gameId: active.id,
        label: `${active.title} — ${score}/${total}`,
      });
    },
    [active, award],
  );

  const restart = useCallback(() => setRunToken((t) => t + 1), []);
  const backToMenu = useCallback(() => setActiveId(null), []);

  const difficulty = active ? skillFor(active.id) : 1;

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => {
        setActiveId(null);
        onClose();
      }}
      title={active ? active.title : 'Math Games'}
    >
      {active ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-[color:var(--lws-line)]">
            <button
              type="button"
              className="lws-btn lws-btn-ghost lws-btn-sm"
              onClick={backToMenu}
            >
              ← All games
            </button>
            <span className="lws-game-difficulty" title="Adapts to your results">
              {difficultyLabel(difficulty)} level
            </span>
            <button
              type="button"
              className="lws-btn lws-btn-secondary lws-btn-sm"
              onClick={restart}
            >
              Restart
            </button>
          </div>
          <div key={`${active.id}-${runToken}`}>
            {active.render({ onComplete: handleComplete, runToken, difficulty })}
          </div>
        </div>
      ) : (
        <div className="space-y-3" data-testid="games-menu">
          <p className="text-[13px] text-[color:var(--lws-muted)]">
            Quick, hands-on activities that build number sense. Difficulty adapts to your
            results, and every game earns XP.
          </p>
          {GAMES.map((game) => {
            const record = getQuizRecord(gameKey(game.id));
            const best = bestScore(record);
            const plays = record.attempts.length;
            return (
              <button
                key={game.id}
                type="button"
                className="lws-game-card"
                onClick={() => {
                  setActiveId(game.id);
                  restart();
                }}
              >
                <span className="lws-game-card-icon" aria-hidden>
                  {GAME_ICONS[game.icon](22, 22)}
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block text-[15px] font-bold text-[color:var(--lws-ink)]">
                    {game.title}
                  </span>
                  <span className="block text-[13px] text-[color:var(--lws-muted)] mt-0.5">
                    {game.description}
                  </span>
                  <span className="block text-[12px] font-bold text-primary-strong mt-1">
                    {plays > 0
                      ? `Best ${best}/5 · ${plays} ${plays === 1 ? 'play' : 'plays'} · `
                      : ''}
                    {difficultyLabel(skillFor(game.id))}
                  </span>
                </span>
                <span
                  className="text-[color:var(--lws-muted)] text-lg font-bold"
                  aria-hidden
                >
                  →
                </span>
              </button>
            );
          })}
        </div>
      )}
    </Modal>
  );
}
