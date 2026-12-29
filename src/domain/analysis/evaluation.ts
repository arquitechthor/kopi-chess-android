import type { Color } from '../chess/types';

/** The engine's verdict on a position, always from White's point of view. */
export type Evaluation =
  | { readonly kind: 'cp'; readonly value: number }
  /** White mates in `moves` if positive, Black in `-moves` if negative. Never 0. */
  | { readonly kind: 'mate'; readonly moves: number }
  | { readonly kind: 'checkmate'; readonly winner: Color };

/** As it is stored: `cp 34`, `mate -3`, `checkmate w`. */
export function formatEvaluation(evaluation: Evaluation): string {
  switch (evaluation.kind) {
    case 'cp':
      return `cp ${evaluation.value}`;
    case 'mate':
      return `mate ${evaluation.moves}`;
    case 'checkmate':
      return `checkmate ${evaluation.winner}`;
  }
}

export function parseEvaluation(text: string): Evaluation {
  const [, kind, value] = /^(cp|mate|checkmate) (-?\d+|w|b)$/.exec(text) ?? [];
  if (kind === 'cp') return { kind, value: Number(value) };
  if (kind === 'mate' && Number(value)) return { kind, moves: Number(value) };
  if (kind === 'checkmate' && (value === 'w' || value === 'b')) return { kind, winner: value };
  throw new Error(`Not an evaluation: ${text}`);
}

const SLOPE = 0.00368208;
const CENTIPAWN_CAP = 1000;

/** How likely `side` is to win, from -1 to 1: Lichess's curve, with a forced mate as a certain result. */
export function winChance(evaluation: Evaluation, side: Color): number {
  let white: number;
  switch (evaluation.kind) {
    case 'cp': {
      const capped = Math.max(-CENTIPAWN_CAP, Math.min(CENTIPAWN_CAP, evaluation.value));
      white = 2 / (1 + Math.exp(-SLOPE * capped)) - 1;
      break;
    }
    case 'mate':
      white = Math.sign(evaluation.moves);
      break;
    case 'checkmate':
      white = evaluation.winner === 'w' ? 1 : -1;
      break;
  }
  return side === 'w' ? white : -white;
}

/** The same chance as Lichess's "Win %", 0 to 100. */
export const winPercent = (evaluation: Evaluation, side: Color): number => 50 + 50 * winChance(evaluation, side);

/** In how many moves `side` mates by force: 0 if it already has, null if it does not. */
export function mateFor(evaluation: Evaluation, side: Color): number | null {
  switch (evaluation.kind) {
    case 'cp':
      return null;
    case 'mate':
      return evaluation.moves > 0 === (side === 'w') ? Math.abs(evaluation.moves) : null;
    case 'checkmate':
      return evaluation.winner === side ? 0 : null;
  }
}
