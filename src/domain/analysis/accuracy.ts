import type { Color } from '../chess/types';
import { winPercent, type Evaluation } from './evaluation';

// Accuracy from 0 to 100, by Lichess's public formulas, ported from
// kopi-chess: how close a player stayed to the engine's play.

/** From the mover's Win % before and after the move. */
export function moveAccuracy(before: number, after: number): number {
  const dropped = before - after;
  if (dropped <= 0) return 100;
  return clamp(103.1668 * Math.exp(-0.04354 * dropped) - 3.1669, 0, 100);
}

/**
 * Each side's accuracy; null if it never moved. The average of a harmonic
 * mean, where blunders weigh heavily, and a mean weighted by how volatile
 * the game was around each move.
 *
 * @param positions the evaluation of every position, the starting one included
 */
export function gameAccuracy(positions: readonly Evaluation[]): Readonly<Record<Color, number | null>> {
  const weights = volatility(positions.map((evaluation) => winPercent(evaluation, 'w')));
  const side = (color: Color): number | null => {
    const first = color === 'w' ? 0 : 1;
    let count = 0;
    let inverses = 0;
    let weighted = 0;
    let total = 0;
    for (let ply = first; ply < positions.length - 1; ply += 2) {
      const accuracy = moveAccuracy(winPercent(positions[ply]!, color), winPercent(positions[ply + 1]!, color));
      count++;
      inverses += 1 / Math.max(accuracy, 1); // a single 0 would wipe out the whole game
      weighted += accuracy * weights[ply]!;
      total += weights[ply]!;
    }
    return count === 0 ? null : (weighted / total + count / inverses) / 2;
  };
  return { w: side('w'), b: side('b') };
}

/** One weight per move: the standard deviation of the Win % in a window of a tenth of the game. */
function volatility(percents: readonly number[]): number[] {
  const moves = percents.length - 1;
  if (moves < 1) return [];
  const size = clamp(Math.floor(moves / 10), 2, 8);
  const windows: (readonly number[])[] = [];
  for (let i = 0; i < size - 2; i++) windows.push(percents.slice(0, size));
  for (let i = 0; i + size <= percents.length; i++) windows.push(percents.slice(i, i + size));
  return windows.map((window) => {
    const mean = window.reduce((sum, value) => sum + value, 0) / window.length;
    const variance = window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / window.length;
    return clamp(Math.sqrt(variance), 0.5, 12);
  });
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
