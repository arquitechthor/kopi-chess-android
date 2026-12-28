import type { Position } from '../../domain/chess/position';
import { isCapture, type Move } from '../../domain/chess/types';

export type Random = () => number;

/** PAWN, level 1: a random legal move, where captures, checks and queening are more tempting. */
export function pawnMove(position: Position, random: Random): Move {
  const moves = position.legalMoves();
  if (moves.length === 0) throw new Error('No legal move');
  const weights = moves.map((move) =>
    1 + (isCapture(move) ? 3 : 0) + (position.apply(move).isInCheck() ? 2 : 0) + (move.promotion === 'q' ? 3 : 0));
  let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
  for (let i = 0; i < moves.length; i++) {
    draw -= weights[i]!;
    if (draw < 0) return moves[i]!;
  }
  return moves[moves.length - 1]!;
}
