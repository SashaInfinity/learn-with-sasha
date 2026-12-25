/**
 * Game contracts — the H5P-style architecture every interactive activity
 * follows. Each game is a self-contained component that reports its own
 * score through `onComplete`, can be embedded anywhere (modal, lesson flow,
 * dashboard), and integrates with the app's existing results store.
 *
 * Games also receive an adaptive `difficulty` (0..3) maintained by the
 * gamification engine — a strong run makes the next one harder, a rough one
 * eases off — and concept tags feed the recommendation engine.
 */
import type { ReactNode } from 'react';

export interface GameProps {
  /** Called once when the student finishes every round. */
  onComplete: (score: number, total: number) => void;
  /** Restart the run when this token changes (the shell bumps it). */
  runToken?: number | string;
  /** Adaptive difficulty 0 (Gentle) .. 3 (Expert). Defaults to 1 (Steady). */
  difficulty?: number;
}

export interface GameMeta {
  id: string;
  title: string;
  description: string;
  icon: 'pie' | 'line' | 'bolt' | 'equals' | 'shape';
  /** Concept tags used by the recommendation engine. */
  concepts: string[];
  /** Renders the game component. */
  render: (props: GameProps) => ReactNode;
}
