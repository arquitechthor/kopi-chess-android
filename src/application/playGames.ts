import type { Color } from '../domain/chess/types';
import { Game, type BotProfile } from '../domain/game/game';
import type { BotPlayer, GameRepository } from './ports';

/** Starting, resuming and playing games against the bots. Every change is saved before it is returned. */
export class PlayGames {
  constructor(
    private readonly bots: BotPlayer,
    private readonly games: GameRepository,
    private readonly now: () => string,
    private readonly newId: () => string,
  ) {}

  start(humanColor: Color, bot: BotProfile): Promise<Game> {
    return this.saved(Game.start(this.newId(), humanColor, bot, this.now()));
  }

  async inProgress(): Promise<Game[]> {
    return (await this.games.inProgress()).flatMap((record) => {
      try {
        return [Game.restore(record)];
      } catch {
        return []; // a damaged record is not worth blocking the app
      }
    });
  }

  async find(id: string): Promise<Game | undefined> {
    const record = await this.games.find(id);
    return record && Game.restore(record);
  }

  async humanMove(game: Game, uci: string): Promise<Game> {
    if (!game.isHumanTurn) throw new Error("Not the person's turn");
    return this.saved(game.play(uci, this.now()));
  }

  /**
   * @param isCurrent asked once the bot answers: false when the game moved on
   *                  meanwhile (resigned, or left), and the answer is dropped
   */
  async botMove(game: Game, isCurrent: () => boolean): Promise<Game | null> {
    if (!game.bot || game.isOver || game.isHumanTurn) throw new Error("Not the bot's turn");
    const uci = await this.bots.chooseMove(game.position, game.bot);
    return isCurrent() ? this.saved(game.play(uci, this.now())) : null;
  }

  resign(game: Game): Promise<Game> {
    return this.saved(game.resign(this.now()));
  }

  private async saved(game: Game): Promise<Game> {
    await this.games.save(game.toRecord());
    return game;
  }
}
