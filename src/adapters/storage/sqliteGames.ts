import { emptyRecords, type BotRecords, type FinishedFilter, type GameRepository } from '../../application/ports';
import type { Color } from '../../domain/chess/types';
import { resultOf, type BotProfile, type GameRecord, type Termination } from '../../domain/game/game';
import type { Database, Statement, Value } from './database';

/** One entry per version of the schema, applied in order. Never edit one that has shipped: add another. */
const MIGRATIONS: readonly (readonly string[])[] = [
  [
    `CREATE TABLE game (
       id          TEXT PRIMARY KEY NOT NULL,
       human_color TEXT NOT NULL CHECK (human_color IN ('w', 'b')),
       bot         TEXT NOT NULL,
       started_at  TEXT NOT NULL,
       finished_at TEXT,
       result      TEXT CHECK (result IN ('won', 'lost', 'drawn')),
       termination TEXT,
       moves       TEXT NOT NULL,
       deleted     INTEGER NOT NULL DEFAULT 0,
       CHECK ((finished_at IS NULL) = (result IS NULL) AND (result IS NULL) = (termination IS NULL))
     )`,
    'CREATE INDEX game_finished_at ON game (finished_at)',
  ],
];

// Two statements instead of an upsert: before Android 11, its SQLite has no ON CONFLICT DO UPDATE.
const INSERT = `INSERT OR IGNORE INTO game (id, human_color, bot, started_at, moves) VALUES (?, ?, ?, ?, '')`;
const UPDATE = 'UPDATE game SET finished_at = ?, result = ?, termination = ?, moves = ? WHERE id = ?';

export class SqliteGames implements GameRepository {
  private constructor(private readonly database: Database) {}

  /** Opens the games, bringing the tables up to date first. */
  static async open(database: Database): Promise<SqliteGames> {
    const version = Number((await database.query('PRAGMA user_version'))[0]?.['user_version'] ?? 0);
    for (let next = version; next < MIGRATIONS.length; next++) {
      await database.write([...MIGRATIONS[next]!, `PRAGMA user_version = ${next + 1}`].map((sql) => ({ sql, params: [] })));
    }
    return new SqliteGames(database);
  }

  save(game: GameRecord): Promise<void> {
    return this.saveAll([game]);
  }

  saveAll(games: readonly GameRecord[]): Promise<void> {
    return this.database.write(games.flatMap(saveStatements));
  }

  async find(id: string): Promise<GameRecord | undefined> {
    const rows = await this.database.query('SELECT * FROM game WHERE id = ? AND deleted = 0', [id]);
    return rows[0] && toRecord(rows[0]);
  }

  async inProgress(): Promise<readonly GameRecord[]> {
    const rows = await this.database.query(
      'SELECT * FROM game WHERE finished_at IS NULL AND deleted = 0 ORDER BY started_at DESC');
    return rows.map(toRecord);
  }

  async finished({ bot, result }: FinishedFilter, offset: number, limit: number): Promise<readonly GameRecord[]> {
    const conditions = ['finished_at IS NOT NULL', 'deleted = 0'];
    const params: string[] = [];
    if (bot) {
      conditions.push('bot = ?');
      params.push(bot);
    }
    if (result) {
      conditions.push('result = ?');
      params.push(result);
    }
    const rows = await this.database.query(
      `SELECT * FROM game WHERE ${conditions.join(' AND ')} ORDER BY finished_at DESC, id
       LIMIT CAST(? AS INTEGER) OFFSET CAST(? AS INTEGER)`,
      [...params, String(limit), String(offset)]);
    return rows.map(toRecord);
  }

  async records(): Promise<BotRecords> {
    const rows = await this.database.query(
      'SELECT bot, result, COUNT(*) AS games FROM game WHERE result IS NOT NULL GROUP BY bot, result');
    const records = emptyRecords();
    for (const { bot, result, games } of rows) {
      const record = records[bot as BotProfile];
      if (record) record[result as 'won' | 'lost' | 'drawn'] = Number(games);
    }
    return records;
  }

  /** Forgets the moves but keeps the row, so the record against the bot stays as it was. */
  delete(id: string): Promise<void> {
    return this.database.write([{ sql: "UPDATE game SET deleted = 1, moves = '' WHERE id = ?", params: [id] }]);
  }
}

function saveStatements(game: GameRecord): Statement[] {
  return [
    { sql: INSERT, params: [game.id, game.humanColor, game.bot, game.startedAt] },
    { sql: UPDATE, params: [game.finishedAt, resultOf(game), game.outcome?.termination ?? null, game.moves.join(' '), game.id] },
  ];
}

function toRecord(row: Record<string, Value>): GameRecord {
  const humanColor = row['human_color'] as Color;
  const termination = row['termination'] as Termination | null;
  const winner = row['result'] === 'drawn' ? null : row['result'] === 'won' ? humanColor : humanColor === 'w' ? 'b' : 'w';
  const moves = String(row['moves']);
  return {
    id: String(row['id']),
    humanColor,
    bot: row['bot'] as BotProfile,
    startedAt: String(row['started_at']),
    finishedAt: row['finished_at'] === null ? null : String(row['finished_at']),
    resigned: termination === 'RESIGNATION',
    outcome: termination ? { winner, termination } : null,
    moves: moves ? moves.split(' ') : [],
  };
}
