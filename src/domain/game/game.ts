import { Position } from '../chess/position';
import { toSan } from '../chess/san';
import { opposite, toUci, type Color, type Move } from '../chess/types';

export const BOTS = ['PAWN', 'KNIGHT', 'BISHOP', 'ROOK', 'QUEEN'] as const;
export type BotProfile = (typeof BOTS)[number];

export type Termination =
  | 'CHECKMATE'
  | 'STALEMATE'
  | 'INSUFFICIENT_MATERIAL'
  | 'THREEFOLD_REPETITION'
  | 'FIFTY_MOVE_RULE'
  | 'RESIGNATION';

export interface Outcome {
  /** `null` for a draw. */
  readonly winner: Color | null;
  readonly termination: Termination;
}

/** How it went for the person. */
export type Result = 'won' | 'lost' | 'drawn';

export interface PlayedMove {
  readonly uci: string;
  readonly san: string;
}

/** What cannot be derived. Everything else comes from replaying the moves, which checks them again. */
export interface GameRecord {
  readonly id: string;
  readonly humanColor: Color;
  readonly bot: BotProfile;
  readonly startedAt: string;
  readonly finishedAt: string | null;
  readonly resigned: boolean;
  /** Kept beside the moves so that lists and records need not replay every game. */
  readonly outcome: Outcome | null;
  readonly moves: readonly string[];
}

export function resultOf({ outcome, humanColor }: Pick<GameRecord, 'outcome' | 'humanColor'>): Result | null {
  if (!outcome) return null;
  return outcome.winner === null ? 'drawn' : outcome.winner === humanColor ? 'won' : 'lost';
}

/** A game between the person and a bot. Immutable: every change gives a new game. */
export class Game {
  private constructor(
    readonly id: string,
    readonly humanColor: Color,
    readonly bot: BotProfile,
    readonly startedAt: string,
    readonly finishedAt: string | null,
    readonly position: Position,
    readonly moves: readonly PlayedMove[],
    readonly outcome: Outcome | null,
    private readonly seen: readonly string[],
  ) {}

  static start(id: string, humanColor: Color, bot: BotProfile, now: string): Game {
    const position = Position.initial();
    return new Game(id, humanColor, bot, now, null, position, [], null, [position.repetitionKey()]);
  }

  /** @throws if the record holds a move that is not legal */
  static restore(record: GameRecord): Game {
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
    return !this.isOver && this.position.sideToMove === this.humanColor;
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
    return new Game(this.id, this.humanColor, this.bot, this.startedAt, now, this.position, this.moves, outcome, this.seen);
  }

  private after(move: Move, now: string): Game {
    const position = this.position.apply(move);
    const seen = [...this.seen, position.repetitionKey()];
    const outcome = outcomeOf(position, seen);
    const moves = [...this.moves, { uci: toUci(move), san: toSan(this.position, move) }];
    return new Game(this.id, this.humanColor, this.bot, this.startedAt, outcome ? now : null, position, moves, outcome, seen);
  }
}

/** Mate comes first: a move that mates and also reaches the fifty-move limit is mate. */
function outcomeOf(position: Position, seen: readonly string[]): Outcome | null {
  if (!position.hasLegalMove()) {
    return position.isInCheck()
      ? { winner: opposite(position.sideToMove), termination: 'CHECKMATE' }
      : { winner: null, termination: 'STALEMATE' };
  }
  if (position.isInsufficientMaterial()) return { winner: null, termination: 'INSUFFICIENT_MATERIAL' };
  const last = seen[seen.length - 1];
  if (seen.filter((key) => key === last).length >= 3) return { winner: null, termination: 'THREEFOLD_REPETITION' };
  if (position.halfmoveClock >= 100) return { winner: null, termination: 'FIFTY_MOVE_RULE' };
  return null;
}
