import { emptyRecords, type BotRecords, type FinishedFilter, type FinishedGame, type GameRepository } from '../../application/ports';
import { resultOf, type GameRecord } from '../../domain/game/game';
import { LocalReviews } from './localReviews';

const KEY = 'kopi-chess.games.v1';

type Stored = GameRecord & { readonly deleted?: boolean };
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Games in the browser's storage: for `npm run dev`, and where version 0.1 of the app kept them. */
export class LocalGames implements GameRepository {
  constructor(private readonly storage: Store) {}

  async save(game: GameRecord): Promise<void> {
    const games = this.all();
    const index = games.findIndex((other) => other.id === game.id);
    if (index < 0) games.unshift(game);
    else games[index] = game;
    this.write(games);
  }

  async find(id: string): Promise<GameRecord | undefined> {
    return this.kept().find((game) => game.id === id);
  }

  async inProgress(): Promise<readonly GameRecord[]> {
    return this.kept().filter((game) => !game.finishedAt);
  }

  async finished({ bot, result }: FinishedFilter, offset: number, limit: number): Promise<readonly FinishedGame[]> {
    const reviews = new LocalReviews(this.storage).all();
    return this.kept()
      .filter((game) => game.finishedAt && (!bot || (bot === 'IMPORTED' ? game.imported : game.bot === bot)) && (!result || resultOf(game) === result))
      .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!) || a.id.localeCompare(b.id))
      .slice(offset, offset + limit)
      .map((game) => ({ ...game, accuracy: game.imported ? null : reviews[game.id]?.result?.accuracy[game.humanColor] ?? null }));
  }

  async records(): Promise<BotRecords> {
    const records = emptyRecords();
    for (const game of this.all()) {
      const result = resultOf(game);
      if (result && game.bot && records[game.bot]) records[game.bot][result]++;
    }
    return records;
  }

  async delete(id: string): Promise<void> {
    this.write(this.all().map((game) => (game.id === id ? { ...game, deleted: true, moves: [] } : game)));
    new LocalReviews(this.storage).delete(id);
  }

  /** Everything version 0.1 saved, for moving it to SQLite. */
  all(): Stored[] {
    try {
      const games: unknown = JSON.parse(this.storage.getItem(KEY) ?? '[]');
      return Array.isArray(games) ? (games as Stored[]) : [];
    } catch {
      return [];
    }
  }

  clear(): void {
    this.storage.removeItem(KEY);
  }

  private kept(): Stored[] {
    return this.all().filter((game) => !game.deleted);
  }

  private write(games: readonly Stored[]): void {
    this.storage.setItem(KEY, JSON.stringify(games));
  }
}
