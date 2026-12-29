import { Game, type GameRecord } from '../../domain/game/game';
import type { Database } from './database';
import type { LocalGames } from './localGames';
import { SqliteGames } from './sqliteGames';

/** The games in SQLite, after moving there the ones version 0.1 kept in the WebView's storage. */
export async function openSqliteGames(database: Database, old: LocalGames): Promise<SqliteGames> {
  const games = await SqliteGames.open(database);
  const records = old.all().flatMap((record): GameRecord[] => {
    try {
      return [Game.restore(record).toRecord()]; // replayed, so it is complete and legal
    } catch {
      return [];
    }
  });
  if (records.length > 0) await games.saveAll(records);
  old.clear(); // only once they are safe in SQLite
  return games;
}
