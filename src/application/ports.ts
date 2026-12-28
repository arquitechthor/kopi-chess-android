import type { Position } from '../domain/chess/position';
import type { BotProfile, GameRecord } from '../domain/game/game';

/** Chooses a bot's move, in UCI. Rejects if the bot cannot play; the game then stays as it was. */
export interface BotPlayer {
  chooseMove(position: Position, bot: BotProfile): Promise<string>;
}

export interface GameRepository {
  save(game: GameRecord): void;
  /** Every game, newest first. */
  all(): readonly GameRecord[];
}
