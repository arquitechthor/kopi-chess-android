import type { Position } from '../domain/chess/position';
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
  readonly bot?: BotProfile;
  readonly result?: Result;
}

export interface GameRepository {
  save(game: GameRecord): Promise<void>;
  find(id: string): Promise<GameRecord | undefined>;
  /** Newest first. */
  inProgress(): Promise<readonly GameRecord[]>;
  /** Newest first. */
  finished(filter: FinishedFilter, offset: number, limit: number): Promise<readonly GameRecord[]>;
  records(): Promise<BotRecords>;
  /** The game is gone from every list, but still counts in the records. */
  delete(id: string): Promise<void>;
}
