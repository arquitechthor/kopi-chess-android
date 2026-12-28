import type { Color } from '../domain/chess/types';
import { BOTS, Game, type BotProfile } from '../domain/game/game';
import type { BotPlayer, GameRepository } from './ports';

/** The person's finished games against one bot. */
export interface BotRecord {
  readonly won: number;
  readonly lost: number;
  readonly drawn: number;
}

/** Starting, resuming and playing games against the bots. Every change is saved before it is returned. */
export class PlayGames {
  constructor(
    private readonly bots: BotPlayer,
    private readonly games: GameRepository,
    private readonly now: () => string,
    private readonly newId: () => string,
  ) {}

  start(humanColor: Color, bot: BotProfile): Game {
    return this.saved(Game.start(this.newId(), humanColor, bot, this.now()));
  }

  inProgress(): Game[] {
    return this.games.all().filter((record) => !record.finishedAt).flatMap((record) => {
      try {
        const game = Game.restore(record);
        return game.isOver ? [] : [game];
      } catch {
        return []; // a damaged record is not worth blocking the app
      }
    });
  }

  /** How the person has done against each bot, resignations included. */
  records(): Readonly<Record<BotProfile, BotRecord>> {
    const records = Object.fromEntries(BOTS.map((bot) => [bot, { won: 0, lost: 0, drawn: 0 }])) as
      Record<BotProfile, { won: number; lost: number; drawn: number }>;
    for (const { bot, humanColor, outcome } of this.games.all()) {
      const record = records[bot];
      if (!outcome || !record) continue;
      if (outcome.winner === null) record.drawn++;
      else if (outcome.winner === humanColor) record.won++;
      else record.lost++;
    }
    return records;
  }

  find(id: string): Game | undefined {
    const record = this.games.all().find((candidate) => candidate.id === id);
    return record && Game.restore(record);
  }

  humanMove(game: Game, uci: string): Game {
    if (!game.isHumanTurn) throw new Error("Not the person's turn");
    return this.saved(game.play(uci, this.now()));
  }

  /**
   * @param isCurrent asked once the bot answers: false when the game moved on
   *                  meanwhile (resigned, or left), and the answer is dropped
   */
  async botMove(game: Game, isCurrent: () => boolean): Promise<Game | null> {
    if (game.isOver || game.isHumanTurn) throw new Error("Not the bot's turn");
    const uci = await this.bots.chooseMove(game.position, game.bot);
    return isCurrent() ? this.saved(game.play(uci, this.now())) : null;
  }

  resign(game: Game): Game {
    return this.saved(game.resign(this.now()));
  }

  private saved(game: Game): Game {
    this.games.save(game.toRecord());
    return game;
  }
}
