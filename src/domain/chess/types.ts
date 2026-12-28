export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionType = 'q' | 'r' | 'b' | 'n';

/** A piece as FEN writes it: upper case for White, lower case for Black. */
export type Piece = 'P' | 'N' | 'B' | 'R' | 'Q' | 'K' | 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

/** 0x88 cell: rank * 16 + file. `cell & 0x88` is non-zero off the board. */
export type Cell = number;

export type MoveKind = 'quiet' | 'capture' | 'double' | 'enPassant' | 'castleK' | 'castleQ';

export interface Move {
  readonly from: Cell;
  readonly to: Cell;
  readonly kind: MoveKind;
  readonly promotion?: PromotionType;
}

export const opposite = (color: Color): Color => (color === 'w' ? 'b' : 'w');
export const colorOf = (piece: Piece): Color => (piece < 'a' ? 'w' : 'b');
export const typeOf = (piece: Piece): PieceType => piece.toLowerCase() as PieceType;
export const pieceOf = (color: Color, type: PieceType): Piece =>
  (color === 'w' ? type.toUpperCase() : type) as Piece;

export const fileOf = (cell: Cell): number => cell & 7;
export const rankOf = (cell: Cell): number => cell >> 4;
export const isOnBoard = (cell: Cell): boolean => (cell & 0x88) === 0;

export function squareName(cell: Cell): string {
  return 'abcdefgh'[fileOf(cell)]! + (rankOf(cell) + 1);
}

export function parseSquare(text: string): Cell {
  if (!/^[a-h][1-8]$/.test(text)) throw new Error(`Not a square: ${text}`);
  return (text.charCodeAt(1) - 49) * 16 + text.charCodeAt(0) - 97;
}

export const isCapture = (move: Move): boolean => move.kind === 'capture' || move.kind === 'enPassant';

export function toUci(move: Move): string {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? '');
}
