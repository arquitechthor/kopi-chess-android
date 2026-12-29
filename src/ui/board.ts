import type { Key } from 'chessground/types';
import type { Position } from '../domain/chess/position';
import { squareName, type Color, type PromotionType } from '../domain/chess/types';
import type { PlayedMove } from '../domain/game/game';

export const cgColor = (color: Color): 'white' | 'black' => (color === 'w' ? 'white' : 'black');

/** Chessground's map from each square to the squares its piece may go to. */
export function destinations(position: Position): Map<Key, Key[]> {
  const dests = new Map<Key, Key[]>();
  for (const move of position.legalMoves()) {
    const from = squareName(move.from) as Key;
    const to = squareName(move.to) as Key;
    const targets = dests.get(from) ?? [];
    if (!targets.includes(to)) targets.push(to);
    dests.set(from, targets);
  }
  return dests;
}

/** The pieces a pawn may become on from→to, best first; empty when it is no promotion. */
export function promotions(position: Position, from: string, to: string): PromotionType[] {
  return position.legalMoves()
    .filter((move) => squareName(move.from) === from && squareName(move.to) === to)
    .flatMap((move) => (move.promotion ? [move.promotion] : []));
}

/** Half-moves to moves, as people count them. */
export const countMoves = (plies: number): number => Math.ceil(plies / 2);

export interface MoveRow {
  readonly number: number;
  readonly white: string;
  readonly black: string;
}

export function moveRows(moves: readonly PlayedMove[]): MoveRow[] {
  const rows: MoveRow[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rows.push({ number: i / 2 + 1, white: moves[i]!.san, black: moves[i + 1]?.san ?? '' });
  }
  return rows;
}
