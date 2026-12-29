import type { Position } from '../../domain/chess/position';
import { isCapture, typeOf, type Move } from '../../domain/chess/types';
import { evaluate, VALUE } from './evaluation';
import type { Random } from './pawnBot';

const DEPTH = 2;
/** Moves this close to the best one (in centipawns) are equally good. */
const MARGIN = 10;
const MATE = 100_000;

/** The move of KNIGHT and BISHOP when they pay attention: negamax with alpha-beta, two half-moves ahead; ties are broken at random. */
export function searchMove(position: Position, random: Random, depth = DEPTH): Move {
  const moves = ordered(position);
  if (moves.length === 0) throw new Error('No legal move');
  // Every root move gets an exact score (full window), so near-equals can be told apart.
  const scores = moves.map((move) => -negamax(position.apply(move), depth - 1, -MATE - 1, MATE + 1, 1));
  const best = Math.max(...scores);
  const good = moves.filter((_, index) => scores[index]! >= best - MARGIN);
  return good[Math.floor(random() * good.length)]!;
}

function negamax(position: Position, depth: number, alpha: number, beta: number, ply: number): number {
  if (!position.hasLegalMove()) return position.isInCheck() ? -(MATE - ply) : 0;
  if (position.isInsufficientMaterial()) return 0;
  if (depth === 0) return evaluate(position);
  for (const move of ordered(position)) {
    const score = -negamax(position.apply(move), depth - 1, -beta, -alpha, ply + 1);
    if (score >= beta) return beta;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

/** Most valuable victim, least valuable attacker first, so the pruning cuts more. */
function ordered(position: Position): Move[] {
  const promise = (move: Move): number => {
    let value = move.promotion ? VALUE[move.promotion] : 0;
    if (isCapture(move)) {
      const victim = position.pieceAt(move.to);
      value += 10 * VALUE[victim ? typeOf(victim) : 'p'] - VALUE[typeOf(position.pieceAt(move.from)!)];
    }
    return value;
  };
  return position.legalMoves()
    .map((move) => ({ move, value: promise(move) }))
    .sort((a, b) => b.value - a.value)
    .map(({ move }) => move);
}
