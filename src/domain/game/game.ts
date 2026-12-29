import { Position } from '../chess/position';
import { toSan } from '../chess/san';
import type { PgnResult } from '../chess/pgn';
import { opposite, toUci, type Color, type Move } from '../chess/types';

export const BOTS = ['PAWN', 'KNIGHT', 'BISHOP', 'ROOK', 'QUEEN'] as const;
export type BotProfile = (typeof BOTS)[number];

export type Termination =
  | 'CHECKMATE'
  | 'STALEMATE'
  | 'INSUFFICIENT_MATERIAL'
  | 'THREEFOLD_REPETITION'
  | 'FIFTY_MOVE_RULE'
  | 'RESIGNATION'
  /** An imported game that ended off the board: we only know the result. */
  | 'OTHER';

export interface Outcome {
  /** `null` for a draw. */
  readonly winner: Color | null;
  readonly termination: Termination;
}

/** How it went for the person. Imported games have none: they are nobody's here. */
export type Result = 'won' | 'lost' | 'drawn';

export interface PlayedMove {
  readonly uci: string;
  readonly san: string;
}

/** What is known of a game that comes from a PGN file. Empty text for what it does not say. */
export interface Imported {
  readonly white: string;
  readonly black: string;
  readonly date: string;
  readonly event: string;
  readonly result: PgnResult;
}

/** What cannot be derived. Everything else comes from replaying the moves, which checks them again. */
export interface GameRecord {
  readonly id: string;
  /** For an imported game, the side the board is seen from. */
  readonly humanColor: Color;
  /** `null` for an imported game. */
  readonly bot: BotProfile | null;
  /** `null` for a game played here. */
  readonly imported: Imported | null;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly resigned: boolean;
  /** Kept beside the moves so that lists and records need not replay every game. */
  readonly outcome: Outcome | null;
  readonly moves: readonly string[];
}

export function resultOf({ outcome, humanColor, imported }: Pick<GameRecord, 'outcome' | 'humanColor' | 'imported'>): Result | null {
  if (!outcome || imported) return null;
  return outcome.winner === null ? 'drawn' : outcome.winner === humanColor ? 'won' : 'lost';
}

/** A game between the person and a bot, or an imported one. Immutable: every change gives a new game. */
export class Game {
  private constructor(
    readonly id: string,
    readonly humanColor: Color,
    readonly bot: BotProfile | null,
    readonly imported: Imported | null,
    readonly startedAt: string,
    readonly finishedAt: string | null,
    readonly position: Position,
    readonly moves: readonly PlayedMove[],
    readonly outcome: Outcome | null,
    private readonly seen: readonly string[],
  ) {}

  static start(id: string, humanColor: Color, bot: BotProfile, now: string): Game {
    const position = Position.initial();
    return new Game(id, humanColor, bot, null, now, null, position, [], null, [position.repetitionKey()]);
  }

  /**
   * A finished game from a PGN file. Only mate and stalemate end it: over the
   * board, a draw by repetition or by fifty moves has to be claimed.
   *
   * @throws if a move is not legal
   */
  static fromPgn(id: string, imported: Imported, moves: readonly string[], at: string): Game {
    const position = Position.initial();
    let game = new Game(id, 'w', null, imported, at, null, position, [], null, []);
    for (const uci of moves) game = game.play(uci, at);
    const { result } = imported;
    const outcome: Outcome | null = game.outcome
      ?? (result === '*' ? null : { winner: result === '1-0' ? 'w' : result === '0-1' ? 'b' : null, termination: 'OTHER' });
    return new Game(id, 'w', null, imported, at, at, game.position, game.moves, outcome, []);
  }

  /** @throws if the record holds a move that is not legal */
  static restore(record: GameRecord): Game {
    if (record.imported) return Game.fromPgn(record.id, record.imported, record.moves, record.finishedAt ?? record.startedAt);
    if (!record.bot) throw new Error(`Game ${record.id} has neither a bot nor players`);
    let game = Game.start(record.id, record.humanColor, record.bot, record.startedAt);
    const at = record.finishedAt ?? record.startedAt;
    for (const uci of record.moves) game = game.play(uci, at);
    return record.resigned && !game.isOver ? game.resign(at) : game;
  }

  toRecord(): GameRecord {
    return {
      id: this.id,
      humanColor: this.humanColor,
      bot: this.bot,
      imported: this.imported,
      startedAt: this.startedAt,
      finishedAt: this.finishedAt,
      resigned: this.outcome?.termination === 'RESIGNATION',
      outcome: this.outcome,
      moves: this.moves.map((move) => move.uci),
    };
  }

  /** The starting position and the one after each move. */
  positions(): Position[] {
    const positions = [Position.initial()];
    for (const { uci } of this.moves) {
      const position = positions[positions.length - 1]!;
      positions.push(position.apply(position.findMove(uci)!));
    }
    return positions;
  }

  get isOver(): boolean {
    return this.outcome !== null;
  }

  get isHumanTurn(): boolean {
    return !this.imported && !this.isOver && this.position.sideToMove === this.humanColor;
  }

  /** @throws if the game is over or the move is not legal */
  play(uci: string, now: string): Game {
    if (this.isOver) throw new Error('The game is over');
    const move = this.position.findMove(uci);
    if (!move) throw new Error(`Illegal move ${uci} in ${this.position.toFen()}`);
    return this.after(move, now);
  }

  resign(now: string): Game {
    if (this.isOver) throw new Error('The game is over');
    const outcome: Outcome = { winner: opposite(this.humanColor), termination: 'RESIGNATION' };
    return new Game(this.id, this.humanColor, this.bot, this.imported, this.startedAt, now, this.position, this.moves, outcome, this.seen);
  }

  private after(move: Move, now: string): Game {
    const position = this.position.apply(move);
    const seen = this.imported ? [] : [...this.seen, position.repetitionKey()];
    const outcome = forcedOutcome(position) ?? (this.imported ? null : drawnOutcome(position, seen));
    const moves = [...this.moves, { uci: toUci(move), san: toSan(this.position, move) }];
    return new Game(this.id, this.humanColor, this.bot, this.imported, this.startedAt, outcome ? now : null, position, moves, outcome, seen);
  }
}

/** Looked at first: a move that mates and also reaches the fifty-move limit is mate. */
function forcedOutcome(position: Position): Outcome | null {
  if (position.hasLegalMove()) return null;
  return position.isInCheck()
    ? { winner: opposite(position.sideToMove), termination: 'CHECKMATE' }
    : { winner: null, termination: 'STALEMATE' };
}

/** Draws that this app declares by itself, without waiting for a claim. */
function drawnOutcome(position: Position, seen: readonly string[]): Outcome | null {
  if (position.isInsufficientMaterial()) return { winner: null, termination: 'INSUFFICIENT_MATERIAL' };
  const last = seen[seen.length - 1];
  if (seen.filter((key) => key === last).length >= 3) return { winner: null, termination: 'THREEFOLD_REPETITION' };
  if (position.halfmoveClock >= 100) return { winner: null, termination: 'FIFTY_MOVE_RULE' };
  return null;
}
