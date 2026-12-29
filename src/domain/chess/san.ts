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

const SAN = /^([NBRQK])?([a-h])?([1-8])?x?([a-h][1-8])(?:=?([NBRQ]))?$/;

/**
 * The legal move that `san` stands for. A little more forgiving than
 * writing, because SAN comes from other programs: check marks and
 * annotations are ignored, castling may use zeros and `=` or `x` may be
 * missing. It never guesses: text that fits several moves is refused.
 */
export function parseSan(position: Position, san: string): Move {
  const text = san.trim().replace(/(?:\s*e\.p\.)?[+#!?]*$/, '').replace(/0/g, 'O');
  const fail = (why: string): Error => new Error(`${why}: ${san} in ${position.toFen()}`);
  let candidates: Move[];
  if (text === 'O-O' || text === 'O-O-O') {
    candidates = position.legalMoves().filter((move) => move.kind === (text === 'O-O' ? 'castleK' : 'castleQ'));
  } else {
    const match = SAN.exec(text);
    if (!match) throw fail('Not a move');
    const [, letter, file, rank, to, promotion] = match;
    const type = letter ? letter.toLowerCase() : 'p';
    // A pawn without an origin file moves straight ahead: "d5" is never a capture.
    const fromFile = file ?? (type === 'p' ? to![0] : undefined);
    candidates = position.legalMoves().filter((move) => {
      const from = squareName(move.from);
      return squareName(move.to) === to
        && move.kind !== 'castleK' && move.kind !== 'castleQ'
        && typeOf(position.pieceAt(move.from)!) === type
        && (!fromFile || from[0] === fromFile)
        && (!rank || from[1] === rank)
        && move.promotion === promotion?.toLowerCase();
    });
  }
  if (candidates.length !== 1) throw fail(candidates.length === 0 ? 'No such move' : 'Ambiguous move');
  return candidates[0]!;
}

/** A line of UCI moves played from `position`, in SAN. Stops at the first move that is not legal. */
export function lineToSan(position: Position, line: readonly string[]): string[] {
  const sans: string[] = [];
  let current = position;
  for (const uci of line) {
    const move = current.findMove(uci);
    if (!move) break;
    sans.push(toSan(current, move));
    current = current.apply(move);
  }
  return sans;
}
