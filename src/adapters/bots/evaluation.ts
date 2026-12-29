import type { Position } from '../../domain/chess/position';
import { colorOf, fileOf, isOnBoard, rankOf, typeOf, type PieceType } from '../../domain/chess/types';

// How good a position looks to KNIGHT and BISHOP, in centipawns, for the side to move:
// material plus where each piece stands. Ported from kopi-chess's Evaluation.

export const VALUE: Readonly<Record<PieceType, number>> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const PAWN_ADVANCE = [0, 0, 5, 10, 20, 30, 50, 0];

export function evaluate(position: Position): number {
  let white = 0;
  for (let cell = 0; cell < 128; cell++) {
    const piece = isOnBoard(cell) ? position.board[cell] : null;
    if (!piece) continue;
    const isWhite = colorOf(piece) === 'w';
    const type = typeOf(piece);
    const rank = isWhite ? rankOf(cell) : 7 - rankOf(cell);
    const score = VALUE[type] + placement(type, fileOf(cell), rank);
    white += isWhite ? score : -score;
  }
  return position.sideToMove === 'w' ? white : -white;
}

/** The square bonus; the rank is counted from the piece's own side. */
function placement(type: PieceType, file: number, rank: number): number {
  // 1 in the four central squares … 7 on the edge.
  const fromCentre = Math.max(Math.abs(2 * file - 7), Math.abs(2 * rank - 7));
  switch (type) {
    case 'p':
      return PAWN_ADVANCE[rank]! + (rank >= 3 && (file === 3 || file === 4) ? 10 : 0);
    case 'n':
      return (7 - fromCentre) * 5 - 15;
    case 'b':
      return (7 - fromCentre) * 3 - 9;
    case 'r':
      return rank === 6 ? 20 : 0;
    case 'q':
      return 7 - fromCentre;
    case 'k':
      return -15 * rank + (rank === 0 && (file === 1 || file === 2 || file === 6) ? 20 : 0);
  }
}
