import { hasLegalMove, isAttacked, kingCell, legalMoves } from './moves';
import {
  colorOf, fileOf, isCapture, isOnBoard, opposite, parseSquare, pieceOf, rankOf, squareName, typeOf,
  type Cell, type Color, type Move, type Piece,
} from './types';

export const INITIAL_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export type Board = readonly (Piece | null)[];

/** Castling right lost when something moves from, or to, a corner. */
const CORNERS: Readonly<Record<number, string>> = { 0x00: 'Q', 0x07: 'K', 0x70: 'q', 0x77: 'k' };

/**
 * Everything needed to continue a game from a given moment: the board plus
 * the state FEN records alongside it. Immutable.
 */
export class Position {
  #legal: readonly Move[] | undefined;

  constructor(
    /** 128 cells, 0x88 layout. */
    readonly board: Board,
    readonly sideToMove: Color,
    /** The castlings still possible in principle: a subset of `KQkq`. */
    readonly castling: string,
    /** The square a pawn skipped with a double push on the previous move. */
    readonly enPassant: Cell | null,
    readonly halfmoveClock: number,
    readonly fullmoveNumber: number,
  ) {}

  static initial(): Position {
    return Position.fromFen(INITIAL_FEN);
  }

  static fromFen(fen: string): Position {
    const [placement, side, castling, ep, half, full] = fen.trim().split(/\s+/);
    const invalid = (why: string): Error => new Error(`Invalid FEN (${why}): ${fen}`);
    const ranks = placement?.split('/') ?? [];
    if (ranks.length !== 8) throw invalid('ranks');
    if (side !== 'w' && side !== 'b') throw invalid('side to move');
    if (!castling || !/^(-|K?Q?k?q?)$/.test(castling)) throw invalid('castling');
    if (!ep || !/^(-|[a-h][36])$/.test(ep)) throw invalid('en passant');

    const board: (Piece | null)[] = new Array<Piece | null>(128).fill(null);
    ranks.forEach((text, index) => {
      let file = 0;
      for (const char of text) {
        if (/[1-8]/.test(char)) {
          file += Number(char);
        } else if (/[pnbrqkPNBRQK]/.test(char) && file < 8) {
          if (/p/i.test(char) && (index === 0 || index === 7)) throw invalid('pawn on the last rank');
          board[(7 - index) * 16 + file++] = char as Piece;
        } else {
          throw invalid('piece');
        }
      }
      if (file !== 8) throw invalid('rank length');
    });
    for (const king of ['K', 'k']) {
      if (board.filter((piece) => piece === king).length !== 1) throw invalid('kings');
    }
    const clock = Number(half ?? 0);
    const number = Number(full ?? 1);
    if (!Number.isInteger(clock) || clock < 0 || !Number.isInteger(number) || number < 1) throw invalid('clocks');
    return new Position(board, side, castling === '-' ? '' : castling, ep === '-' ? null : parseSquare(ep), clock, number);
  }

  /** Piece placement as FEN writes it: also what the board on screen needs. */
  placement(): string {
    const ranks: string[] = [];
    for (let rank = 7; rank >= 0; rank--) {
      let text = '';
      let empty = 0;
      for (let file = 0; file < 8; file++) {
        const piece = this.board[rank * 16 + file];
        if (!piece) {
          empty++;
          continue;
        }
        text += (empty || '') + piece;
        empty = 0;
      }
      ranks.push(text + (empty || ''));
    }
    return ranks.join('/');
  }

  toFen(): string {
    const ep = this.enPassant === null ? '-' : squareName(this.enPassant);
    return `${this.placement()} ${this.sideToMove} ${this.castling || '-'} ${ep} ${this.halfmoveClock} ${this.fullmoveNumber}`;
  }

  /** Empty means the game is over: checkmate if in check, stalemate otherwise. */
  legalMoves(): readonly Move[] {
    return (this.#legal ??= legalMoves(this));
  }

  hasLegalMove(): boolean {
    return this.#legal ? this.#legal.length > 0 : hasLegalMove(this);
  }

  isInCheck(): boolean {
    return isAttacked(this.board, kingCell(this.board, this.sideToMove), opposite(this.sideToMove));
  }

  /** The position after `move`, which must be one of this position's legal moves. */
  apply(move: Move): Position {
    const { from, to } = move;
    const piece = this.board[from];
    if (!piece) throw new Error(`No piece on ${squareName(from)}`);
    const side = this.sideToMove;
    const board = this.board.slice();
    board[from] = null;
    board[to] = move.promotion ? pieceOf(side, move.promotion) : piece;
    if (move.kind === 'enPassant') {
      // The captured pawn stands beside the mover, not on the destination.
      board[rankOf(from) * 16 + fileOf(to)] = null;
    } else if (move.kind === 'castleK') {
      board[from + 3] = null;
      board[from + 1] = pieceOf(side, 'r');
    } else if (move.kind === 'castleQ') {
      board[from - 4] = null;
      board[from - 1] = pieceOf(side, 'r');
    }

    let castling = this.castling;
    if (castling) {
      if (typeOf(piece) === 'k') castling = castling.replace(side === 'w' ? /[KQ]/g : /[kq]/g, '');
      // A move from a corner moves that rook; a move to a corner captures it.
      for (const cell of [from, to]) {
        const lost = CORNERS[cell];
        if (lost) castling = castling.replace(lost, '');
      }
    }

    return new Position(
      board,
      opposite(side),
      castling,
      move.kind === 'double' ? (from + to) / 2 : null,
      typeOf(piece) === 'p' || isCapture(move) ? 0 : this.halfmoveClock + 1,
      side === 'b' ? this.fullmoveNumber + 1 : this.fullmoveNumber,
    );
  }

  /**
   * What makes this position "the same" as another for the repetition rule:
   * pieces, side to move, castling rights and an en passant capture that is
   * really possible. Not the clocks.
   */
  repetitionKey(): string {
    let ep = '-';
    if (this.enPassant !== null) {
      const capture = this.legalMoves().some((move) => move.kind === 'enPassant');
      if (capture) ep = squareName(this.enPassant);
    }
    return `${this.placement()} ${this.sideToMove} ${this.castling} ${ep}`;
  }

  /** Neither side can ever checkmate, whatever both play (ADR-008 of kopi-chess). */
  isInsufficientMaterial(): boolean {
    let knights = 0;
    let bishops = 0;
    const bishopShades = new Set<number>();
    for (let cell = 0; cell < 128; cell++) {
      const piece = isOnBoard(cell) ? this.board[cell] : null;
      if (!piece) continue;
      switch (typeOf(piece)) {
        case 'k':
          break;
        case 'n':
          knights++;
          break;
        case 'b':
          bishops++;
          bishopShades.add((fileOf(cell) + rankOf(cell)) % 2);
          break;
        default:
          return false;
      }
    }
    return knights > 0 ? knights === 1 && bishops === 0 : bishopShades.size < 2;
  }

  /** The legal move written in UCI (`e2e4`, `e7e8q`), if there is one. */
  findMove(uci: string): Move | undefined {
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return undefined;
    const from = parseSquare(uci.slice(0, 2));
    const to = parseSquare(uci.slice(2, 4));
    return this.legalMoves().find((move) => move.from === from && move.to === to && (move.promotion ?? '') === uci.slice(4));
  }

  pieceAt(cell: Cell): Piece | null {
    return this.board[cell] ?? null;
  }

  colorAt(cell: Cell): Color | null {
    const piece = this.board[cell];
    return piece ? colorOf(piece) : null;
  }
}
