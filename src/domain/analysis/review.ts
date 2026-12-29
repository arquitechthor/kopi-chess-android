import type { Position } from '../chess/position';
import type { Color } from '../chess/types';
import type { PlayedMove } from '../game/game';
import { mateFor, winChance, type Evaluation } from './evaluation';

export const CATEGORIES = ['BOOK', 'BEST', 'GOOD', 'INACCURACY', 'MISTAKE', 'BLUNDER', 'MISSED_MATE'] as const;
export type Category = (typeof CATEGORIES)[number];

/** What the engine said about one position. */
export interface Verdict {
  readonly evaluation: Evaluation;
  /** The best line, in UCI. Empty when the game is over. */
  readonly line: readonly string[];
}

export interface MoveReview {
  readonly category: Category;
  readonly best: string;
  /** For a `MISSED_MATE`, how long the mate was. */
  readonly missedMate: number | null;
}

/** The longest mate whose loss is a `MISSED_MATE`. */
const MISSED_MATE_LIMIT = 5;
/** Two searches of nearly the same position never agree to the last decimal. */
const BEST_TOLERANCE = 0.01;

/**
 * What a move was worth (kopi-chess's MoveClassifier): first match wins, and
 * errors are measured by the win chance given away, with Lichess's thresholds.
 */
export function reviewMove(
  before: Position, played: string, verdictBefore: Verdict, verdictAfter: Verdict, inBook: boolean,
): MoveReview {
  const mover: Color = before.sideToMove;
  const best = verdictBefore.line[0]!;
  const mate = mateFor(verdictBefore.evaluation, mover);
  if (mate !== null && mate <= MISSED_MATE_LIMIT && mateFor(verdictAfter.evaluation, mover) === null) {
    return { category: 'MISSED_MATE', best, missedMate: mate };
  }
  const loss = winChance(verdictBefore.evaluation, mover) - winChance(verdictAfter.evaluation, mover);
  let category: Category;
  if (before.legalMoves().length === 1) category = 'BEST'; // a forced move cannot be an error
  else if (inBook) category = 'BOOK';
  else if (played === best || loss <= BEST_TOLERANCE) category = 'BEST';
  else if (loss < 0.1) category = 'GOOD';
  else if (loss < 0.2) category = 'INACCURACY';
  else if (loss < 0.3) category = 'MISTAKE';
  else category = 'BLUNDER';
  return { category, best, missedMate: null };
}

/**
 * The review of every move whose two positions have a verdict: all of them
 * once the analysis is done, the first ones while it runs.
 *
 * @param bookPlies how many moves, from the first, are still in the opening book
 */
export function reviewMoves(
  positions: readonly Position[], moves: readonly PlayedMove[], verdicts: readonly Verdict[], bookPlies: number,
): MoveReview[] {
  return moves.slice(0, Math.max(0, verdicts.length - 1)).map((move, index) =>
    reviewMove(positions[index]!, move.uci, verdicts[index]!, verdicts[index + 1]!, index < bookPlies));
}
