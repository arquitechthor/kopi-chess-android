import type { GameRepository } from '../../application/ports';
import type { GameRecord } from '../../domain/game/game';

const KEY = 'kopi-chess.games.v1';

/**
 * Games in the WebView's own storage, inside the app's private data. Enough
 * for the prototype; the history phase moves them to SQLite.
 */
export class LocalGames implements GameRepository {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  all(): readonly GameRecord[] {
    try {
      const games: unknown = JSON.parse(this.storage.getItem(KEY) ?? '[]');
      return Array.isArray(games) ? (games as GameRecord[]) : [];
    } catch {
      return [];
    }
  }

  save(game: GameRecord): void {
    const games = [...this.all()];
    const index = games.findIndex((other) => other.id === game.id);
    if (index < 0) games.unshift(game);
    else games[index] = game;
    this.storage.setItem(KEY, JSON.stringify(games));
  }
}
