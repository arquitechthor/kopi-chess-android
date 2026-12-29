import { emptyRecords, type BotRecords, type FinishedFilter, type FinishedGame, type GameRepository } from '../../application/ports';
import type { PgnResult } from '../../domain/chess/pgn';
import type { Color } from '../../domain/chess/types';
import { resultOf, type BotProfile, type GameRecord, type Imported, type Termination } from '../../domain/game/game';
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
  [
    `CREATE TABLE review (
       game_id        TEXT PRIMARY KEY NOT NULL,
       engine         TEXT NOT NULL,
       nodes          INTEGER NOT NULL,
       started_at     TEXT NOT NULL,
       completed_at   TEXT,
       opening_eco    TEXT,
       opening_name   TEXT,
       book_plies     INTEGER,
       white_accuracy REAL,
       black_accuracy REAL
     )`,
    // 'cp 34', 'mate -3' or 'checkmate w', from White's side; the best line in UCI.
    `CREATE TABLE verdict (
       game_id    TEXT NOT NULL,
       ply        INTEGER NOT NULL,
       evaluation TEXT NOT NULL,
       line       TEXT NOT NULL,
       PRIMARY KEY (game_id, ply)
     )`,
  ],
  // Imported games: no bot, and what the PGN said, as JSON. SQLite cannot
  // loosen a column, so the table is made again.
  [
    'ALTER TABLE game RENAME TO game_v2',
    `CREATE TABLE game (
       id          TEXT PRIMARY KEY NOT NULL,
       human_color TEXT NOT NULL CHECK (human_color IN ('w', 'b')),
       bot         TEXT,
       imported    TEXT,
       started_at  TEXT NOT NULL,
       finished_at TEXT,
       result      TEXT CHECK (result IN ('won', 'lost', 'drawn')),
       termination TEXT,
       moves       TEXT NOT NULL,
       deleted     INTEGER NOT NULL DEFAULT 0,
       CHECK ((bot IS NULL) = (imported IS NOT NULL)),
       CHECK (imported IS NOT NULL
              OR ((finished_at IS NULL) = (result IS NULL) AND (result IS NULL) = (termination IS NULL)))
     )`,
    `INSERT INTO game (id, human_color, bot, started_at, finished_at, result, termination, moves, deleted)
       SELECT id, human_color, bot, started_at, finished_at, result, termination, moves, deleted FROM game_v2`,
    'DROP TABLE game_v2',
    'CREATE INDEX game_finished_at ON game (finished_at)',
  ],
];

// Two statements instead of an upsert: before Android 11, its SQLite has no ON CONFLICT DO UPDATE.
const INSERT = `INSERT OR IGNORE INTO game (id, human_color, bot, imported, started_at, moves) VALUES (?, ?, ?, ?, ?, '')`;
const UPDATE = 'UPDATE game SET finished_at = ?, result = ?, termination = ?, moves = ?, deleted = 0 WHERE id = ?';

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

  async finished({ bot, result }: FinishedFilter, offset: number, limit: number): Promise<readonly FinishedGame[]> {
    const conditions = ['finished_at IS NOT NULL', 'deleted = 0'];
    const params: string[] = [];
    if (bot === 'IMPORTED') {
      conditions.push('imported IS NOT NULL');
    } else if (bot) {
      conditions.push('bot = ?');
      params.push(bot);
    }
    if (result) {
      conditions.push('result = ?');
      params.push(result);
    }
    const rows = await this.database.query(
      `SELECT game.*, CASE WHEN imported IS NOT NULL THEN NULL WHEN human_color = 'w' THEN white_accuracy ELSE black_accuracy END AS accuracy
       FROM game LEFT JOIN review ON review.game_id = game.id WHERE ${conditions.join(' AND ')} ORDER BY finished_at DESC, id
       LIMIT CAST(? AS INTEGER) OFFSET CAST(? AS INTEGER)`,
      [...params, String(limit), String(offset)]);
    return rows.map((row) => ({ ...toRecord(row), accuracy: row['accuracy'] === null ? null : Number(row['accuracy']) }));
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

  /** Forgets the moves and the review but keeps the row, so the record against the bot stays as it was. */
  delete(id: string): Promise<void> {
    return this.database.write([
      { sql: "UPDATE game SET deleted = 1, moves = '' WHERE id = ?", params: [id] },
      { sql: 'DELETE FROM verdict WHERE game_id = ?', params: [id] },
      { sql: 'DELETE FROM review WHERE game_id = ?', params: [id] },
    ]);
  }
}

function saveStatements(game: GameRecord): Statement[] {
  return [
    { sql: INSERT, params: [game.id, game.humanColor, game.bot, game.imported && JSON.stringify(game.imported), game.startedAt] },
    { sql: UPDATE, params: [game.finishedAt, resultOf(game), game.outcome?.termination ?? null, game.moves.join(' '), game.id] },
  ];
}

const winnerOf = (result: PgnResult): Color | null => (result === '1-0' ? 'w' : result === '0-1' ? 'b' : null);

function toRecord(row: Record<string, Value>): GameRecord {
  const imported = row['imported'] ? (JSON.parse(String(row['imported'])) as Imported) : null;
  const humanColor = row['human_color'] as Color;
  const termination = row['termination'] as Termination | null;
  const winner = imported ? winnerOf(imported.result)
    : row['result'] === 'drawn' ? null : row['result'] === 'won' ? humanColor : humanColor === 'w' ? 'b' : 'w';
  const moves = String(row['moves']);
  return {
    id: String(row['id']),
    humanColor,
    bot: row['bot'] as BotProfile | null,
    imported,
    startedAt: String(row['started_at']),
    finishedAt: row['finished_at'] === null ? null : String(row['finished_at']),
    resigned: termination === 'RESIGNATION',
    outcome: termination ? { winner, termination } : null,
    moves: moves ? moves.split(' ') : [],
  };
}
