import type { ReviewRepository, ReviewResult, StoredReview } from '../../application/ports';
import { formatEvaluation, parseEvaluation } from '../../domain/analysis/evaluation';
import type { Verdict } from '../../domain/analysis/review';
import type { Database, Statement } from './database';

/** The tables are SqliteGames's to create: open that first. */
export class SqliteReviews implements ReviewRepository {
  constructor(private readonly database: Database) {}

  async find(gameId: string): Promise<StoredReview | undefined> {
    const [[review], verdicts] = await Promise.all([
      this.database.query('SELECT * FROM review WHERE game_id = ?', [gameId]),
      this.database.query('SELECT evaluation, line FROM verdict WHERE game_id = ? ORDER BY ply', [gameId]),
    ]);
    if (!review) return undefined;
    const accuracy = (column: string): number | null => (review[column] === null ? null : Number(review[column]));
    return {
      engine: String(review['engine']),
      nodes: Number(review['nodes']),
      verdicts: verdicts.map((row) => ({
        evaluation: parseEvaluation(String(row['evaluation'])),
        line: row['line'] ? String(row['line']).split(' ') : [],
      })),
      result: review['completed_at'] === null ? null : {
        completedAt: String(review['completed_at']),
        opening: review['opening_eco'] === null ? null
          : { eco: String(review['opening_eco']), name: String(review['opening_name']) },
        bookPlies: Number(review['book_plies']),
        accuracy: { w: accuracy('white_accuracy'), b: accuracy('black_accuracy') },
      },
    };
  }

  begin(gameId: string, engine: string, nodes: number, now: string): Promise<void> {
    return this.database.write(beginStatements(gameId, engine, nodes, now));
  }

  addVerdict(gameId: string, ply: number, verdict: Verdict): Promise<void> {
    return this.database.write([verdictStatement(gameId, ply, verdict)]);
  }

  complete(gameId: string, result: ReviewResult): Promise<void> {
    return this.database.write([completeStatement(gameId, result)]);
  }

  put(gameId: string, { engine, nodes, verdicts, result }: StoredReview): Promise<void> {
    return this.database.write([
      ...beginStatements(gameId, engine, nodes, result!.completedAt),
      ...verdicts.map((verdict, ply) => verdictStatement(gameId, ply, verdict)),
      completeStatement(gameId, result!),
    ]);
  }

  async unfinished(): Promise<readonly string[]> {
    const rows = await this.database.query('SELECT game_id FROM review WHERE completed_at IS NULL ORDER BY started_at');
    return rows.map((row) => String(row['game_id']));
  }
}

const beginStatements = (gameId: string, engine: string, nodes: number, now: string): Statement[] => [
  { sql: 'DELETE FROM verdict WHERE game_id = ?', params: [gameId] },
  { sql: 'DELETE FROM review WHERE game_id = ?', params: [gameId] },
  { sql: 'INSERT INTO review (game_id, engine, nodes, started_at) VALUES (?, ?, ?, ?)', params: [gameId, engine, nodes, now] },
];

const verdictStatement = (gameId: string, ply: number, { evaluation, line }: Verdict): Statement => ({
  sql: 'INSERT INTO verdict (game_id, ply, evaluation, line) VALUES (?, ?, ?, ?)',
  params: [gameId, ply, formatEvaluation(evaluation), line.join(' ')],
});

const completeStatement = (gameId: string, { completedAt, opening, bookPlies, accuracy }: ReviewResult): Statement => ({
  sql: `UPDATE review SET completed_at = ?, opening_eco = ?, opening_name = ?, book_plies = ?,
          white_accuracy = ?, black_accuracy = ? WHERE game_id = ?`,
  params: [completedAt, opening?.eco ?? null, opening?.name ?? null, bookPlies, accuracy.w, accuracy.b, gameId],
});
