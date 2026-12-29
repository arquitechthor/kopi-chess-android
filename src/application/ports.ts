import type { Verdict } from '../domain/analysis/review';
import type { Position } from '../domain/chess/position';
import type { Color } from '../domain/chess/types';
import { BOTS, type BotProfile, type GameRecord, type Result } from '../domain/game/game';

/** Chooses a bot's move, in UCI. Rejects if the bot cannot play; the game then stays as it was. */
export interface BotPlayer {
  chooseMove(position: Position, bot: BotProfile): Promise<string>;
}

/** The person's finished games against one bot, deleted ones included. */
export type BotRecord = Record<Result, number>;
export type BotRecords = Record<BotProfile, BotRecord>;

export function emptyRecords(): BotRecords {
  return Object.fromEntries(BOTS.map((bot) => [bot, { won: 0, lost: 0, drawn: 0 }])) as BotRecords;
}

export interface FinishedFilter {
  readonly bot?: BotProfile | 'IMPORTED';
  readonly result?: Result;
}

export interface FinishedGame extends GameRecord {
  /** The person's accuracy, once the game is reviewed. Never for an imported one. */
  readonly accuracy: number | null;
}

/** Takes a text out of the app: to a file, to another app or to the clipboard. */
export interface TextExporter {
  /** False if the person changed their mind. */
  save(name: string, text: string): Promise<boolean>;
  share(name: string, text: string): Promise<void>;
  copy(text: string): Promise<void>;
}

export interface GameRepository {
  save(game: GameRecord): Promise<void>;
  find(id: string): Promise<GameRecord | undefined>;
  /** Newest first. */
  inProgress(): Promise<readonly GameRecord[]>;
  /** Newest first. */
  finished(filter: FinishedFilter, offset: number, limit: number): Promise<readonly FinishedGame[]>;
  records(): Promise<BotRecords>;
  /** The game is gone from every list, and its review with it, but still counts in the records. */
  delete(id: string): Promise<void>;
}

export interface Opening {
  readonly eco: string;
  readonly name: string;
}

export interface OpeningBook {
  lookup(position: Position): Opening | undefined;
}

/** The engine that reviews games, at full strength and with the same budget for every position. */
export interface ReviewEngine {
  readonly nodes: number;
  name(): Promise<string>;
  analyse(position: Position): Promise<Verdict>;
  /** Gives up the running search, and the memory it takes. */
  close(): void;
}

/** What a finished review adds to the engine's verdicts. */
export interface ReviewResult {
  readonly completedAt: string;
  readonly opening: Opening | null;
  /** How many moves, from the first, are still in the opening book. */
  readonly bookPlies: number;
  readonly accuracy: Readonly<Record<Color, number | null>>;
}

export interface StoredReview {
  readonly engine: string;
  readonly nodes: number;
  /** One per position analysed so far, from the starting one. */
  readonly verdicts: readonly Verdict[];
  /** `null` while it is not finished. */
  readonly result: ReviewResult | null;
}

/** Each position is saved as soon as it is analysed, so nothing is ever searched twice. */
export interface ReviewRepository {
  find(gameId: string): Promise<StoredReview | undefined>;
  /** Starts a review, or starts it over. */
  begin(gameId: string, engine: string, nodes: number, now: string): Promise<void>;
  addVerdict(gameId: string, ply: number, verdict: Verdict): Promise<void>;
  complete(gameId: string, result: ReviewResult): Promise<void>;
  /** Keeps a finished review from elsewhere, in place of any other. */
  put(gameId: string, review: StoredReview): Promise<void>;
  /** The games whose review was started and not finished, oldest first. */
  unfinished(): Promise<readonly string[]>;
}
