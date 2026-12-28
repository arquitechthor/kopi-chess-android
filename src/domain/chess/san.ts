import type { Position } from './position';
import { fileOf, isCapture, rankOf, squareName, typeOf, type Move } from './types';

/** The Standard Algebraic Notation of a legal move, with the English piece letters. */
export function toSan(position: Position, move: Move): string {
  const after = position.apply(move);
  const suffix = after.isInCheck() ? (after.hasLegalMove() ? '+' : '#') : '';
  if (move.kind === 'castleK') return `O-O${suffix}`;
  if (move.kind === 'castleQ') return `O-O-O${suffix}`;

  const type = typeOf(position.pieceAt(move.from)!);
  const to = squareName(move.to);
  const taking = isCapture(move) ? 'x' : '';
  if (type === 'p') {
    const origin = taking ? squareName(move.from)[0] : '';
    const promotion = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
    return `${origin}${taking}${to}${promotion}${suffix}`;
  }
  return `${type.toUpperCase()}${disambiguation(position, move)}${taking}${to}${suffix}`;
}

/** Nothing if no other piece of the type can go there, else the file, the rank or both. */
function disambiguation(position: Position, move: Move): string {
  const piece = position.pieceAt(move.from);
  const rivals = position.legalMoves()
    .filter((other) => other.to === move.to && other.from !== move.from && position.pieceAt(other.from) === piece)
    .map((other) => other.from);
  if (rivals.length === 0) return '';
  const name = squareName(move.from);
  if (rivals.every((cell) => fileOf(cell) !== fileOf(move.from))) return name[0]!;
  if (rivals.every((cell) => rankOf(cell) !== rankOf(move.from))) return name[1]!;
  return name;
}
