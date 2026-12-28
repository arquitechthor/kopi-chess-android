import type { Board, Position } from './position';
import {
  colorOf, isOnBoard, opposite, pieceOf, rankOf, typeOf,
  type Cell, type Color, type Move, type Piece, type PromotionType,
} from './types';

// Move generation on the 0x88 board, ported from kopi-chess's MoveGenerator:
// one rank up is +16, one file right is +1.

const KNIGHT = [33, 31, 18, 14, -14, -18, -31, -33];
const DIAGONAL = [17, 15, -15, -17];
const STRAIGHT = [16, 1, -1, -16];
const ALL = [17, 16, 15, 1, -1, -15, -16, -17];
const PROMOTIONS: readonly PromotionType[] = ['q', 'r', 'b', 'n'];

export function kingCell(board: Board, color: Color): Cell {
  const cell = board.indexOf(pieceOf(color, 'k'));
  if (cell < 0) throw new Error(`No ${color} king on the board`);
  return cell;
}

/** Looks outwards from `cell`: attacks are symmetric, so a knight a knight's jump away attacks it. */
export function isAttacked(board: Board, cell: Cell, by: Color): boolean {
  const holds = (at: Cell, piece: Piece): boolean => isOnBoard(at) && board[at] === piece;
  const pawnRank = by === 'w' ? -16 : 16;
  const pawn = pieceOf(by, 'p');
  if (holds(cell + pawnRank - 1, pawn) || holds(cell + pawnRank + 1, pawn)) return true;
  const knight = pieceOf(by, 'n');
  for (const offset of KNIGHT) if (holds(cell + offset, knight)) return true;
  const king = pieceOf(by, 'k');
  for (const offset of ALL) if (holds(cell + offset, king)) return true;
  const queen = pieceOf(by, 'q');
  return attackedAlong(board, cell, DIAGONAL, pieceOf(by, 'b'), queen)
    || attackedAlong(board, cell, STRAIGHT, pieceOf(by, 'r'), queen);
}

function attackedAlong(board: Board, cell: Cell, offsets: readonly number[], slider: Piece, queen: Piece): boolean {
  for (const offset of offsets) {
    for (let at = cell + offset; isOnBoard(at); at += offset) {
      const piece = board[at];
      if (!piece) continue;
      if (piece === slider || piece === queen) return true;
      break;
    }
  }
  return false;
}

/** The simplest correct filter: play each move and see whether the king is left attacked. */
export function legalMoves(position: Position): Move[] {
  return pseudoLegalMoves(position).filter((move) => isLegal(position, move));
}

export function hasLegalMove(position: Position): boolean {
  return pseudoLegalMoves(position).some((move) => isLegal(position, move));
}

function isLegal(position: Position, move: Move): boolean {
  const side = position.sideToMove;
  const { board } = position.apply(move);
  return !isAttacked(board, kingCell(board, side), opposite(side));
}

function pseudoLegalMoves(position: Position): Move[] {
  const { board, sideToMove: side } = position;
  const moves: Move[] = [];
  for (let from = 0; from < 128; from++) {
    const piece = isOnBoard(from) ? board[from] : null;
    if (!piece || colorOf(piece) !== side) continue;
    switch (typeOf(piece)) {
      case 'n':
        addTargets(board, side, from, KNIGHT, false, moves);
        break;
      case 'k':
        addTargets(board, side, from, ALL, false, moves);
        addCastlings(position, from, moves);
        break;
      case 'b':
        addTargets(board, side, from, DIAGONAL, true, moves);
        break;
      case 'r':
        addTargets(board, side, from, STRAIGHT, true, moves);
        break;
      case 'q':
        addTargets(board, side, from, ALL, true, moves);
        break;
      case 'p':
        addPawnMoves(position, from, moves);
        break;
    }
  }
  return moves;
}

function addTargets(board: Board, side: Color, from: Cell, offsets: readonly number[], slides: boolean, moves: Move[]): void {
  for (const offset of offsets) {
    for (let to = from + offset; isOnBoard(to); to += offset) {
      const target = board[to];
      if (!target) {
        moves.push({ from, to, kind: 'quiet' });
        if (slides) continue;
      } else if (colorOf(target) !== side) {
        moves.push({ from, to, kind: 'capture' });
      }
      break;
    }
  }
}

/** Generated only when fully legal: not out of, through or into check. */
function addCastlings(position: Position, from: Cell, moves: Move[]): void {
  const { board, sideToMove: side, castling } = position;
  const home = side === 'w' ? 0x04 : 0x74;
  if (from !== home) return;
  const opponent = opposite(side);
  const rook = pieceOf(side, 'r');
  for (const kind of ['castleK', 'castleQ'] as const) {
    const kingside = kind === 'castleK';
    const right = kingside ? 'k' : 'q';
    if (!castling.includes(side === 'w' ? right.toUpperCase() : right)) continue;
    const step = kingside ? 1 : -1;
    const rookCell = kingside ? from + 3 : from - 4;
    if (board[rookCell] !== rook) continue;
    let clear = true;
    for (let cell = from + step; cell !== rookCell; cell += step) if (board[cell]) clear = false;
    if (clear && ![from, from + step, from + 2 * step].some((cell) => isAttacked(board, cell, opponent))) {
      moves.push({ from, to: from + 2 * step, kind });
    }
  }
}

function addPawnMoves(position: Position, from: Cell, moves: Move[]): void {
  const { board, sideToMove: side, enPassant } = position;
  const forward = side === 'w' ? 16 : -16;
  const add = (to: Cell, kind: 'quiet' | 'capture'): void => {
    if (rankOf(to) === 0 || rankOf(to) === 7) {
      for (const promotion of PROMOTIONS) moves.push({ from, to, kind, promotion });
    } else {
      moves.push({ from, to, kind });
    }
  };
  const one = from + forward;
  if (isOnBoard(one) && !board[one]) {
    add(one, 'quiet');
    const two = one + forward;
    if (rankOf(from) === (side === 'w' ? 1 : 6) && !board[two]) moves.push({ from, to: two, kind: 'double' });
  }
  for (const to of [one - 1, one + 1]) {
    if (!isOnBoard(to)) continue;
    const target = board[to];
    if (target) {
      if (colorOf(target) !== side) add(to, 'capture');
    } else if (to === enPassant) {
      moves.push({ from, to, kind: 'enPassant' });
    }
  }
}

/** Counts the positions `depth` half-moves away: the standard proof that move generation is right. */
export function perft(position: Position, depth: number): number {
  if (depth === 0) return 1;
  const moves = position.legalMoves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const move of moves) nodes += perft(position.apply(move), depth - 1);
  return nodes;
}
