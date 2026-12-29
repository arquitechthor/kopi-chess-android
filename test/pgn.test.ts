import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test } from 'vitest';
import { LocalGames } from '../src/adapters/storage/localGames';
import { LocalReviews } from '../src/adapters/storage/localReviews';
import { SqliteGames } from '../src/adapters/storage/sqliteGames';
import { SqliteReviews } from '../src/adapters/storage/sqliteReviews';
import { ExportGames } from '../src/application/exportGames';
import { ImportGames, type ImportReport } from '../src/application/importGames';
import type { GameRepository, ReviewRepository, StoredReview } from '../src/application/ports';
import { gameAccuracy } from '../src/domain/analysis/accuracy';
import type { Verdict } from '../src/domain/analysis/review';
import { formatPgn, parsePgn } from '../src/domain/chess/pgn';
import { opposite, toUci } from '../src/domain/chess/types';
import { Game } from '../src/domain/game/game';
import { memoryStorage, nodeDatabase } from './support';

const NOW = '2026-12-29T12:00:00.000Z';

const LICHESS = `[Event "Paris"]
[Site "?"]
[Date "1858.??.??"]
[White "Paul \\"The Pride\\" Morphy"]
[Black "Duke Karl"]
[Result "1-0"]

1. e4 { [%eval 0.36] [%clk 0:03:00] } 1... e5 2. Nf3 d6 (2... Nc6 3. Bb5 (3. Bc4 {quiet}) 3... a6) 3.d4 Bg4?! $6
; a whole line of comment
4. dxe5 Bxf3 5. Qxf3 dxe5 1-0`;

describe('reading PGN', () => {
  test('keeps tags, moves and comments, and skips the rest', () => {
    const [game, ...others] = parsePgn(LICHESS);
    expect(others).toEqual([]);
    expect(game!.tags.get('White')).toBe('Paul "The Pride" Morphy');
    expect(game!.moves.map(({ san }) => san)).toEqual(
      ['e4', 'e5', 'Nf3', 'd6', 'd4', 'Bg4?!', 'dxe5', 'Bxf3', 'Qxf3', 'dxe5']);
    expect(game!.moves[0]!.comment).toBe('[%eval 0.36] [%clk 0:03:00]');
    expect(game!.result).toBe('1-0');
  });

  test('several games, with and without tags, blank lines or a result', () => {
    const games = parsePgn('\uFEFF1. e4 e5 *\r\n\r\n[White "A"]\r\n[Result "0-1"]\r\n1. d4 d5\r\n[White "B"]\r\n\r\n1-0\r\n1. c4 1/2-1/2');
    expect(games.map(({ moves, result }) => [moves.length, result])).toEqual([[2, '*'], [2, '0-1'], [0, '1-0'], [1, '1/2-1/2']]);
  });

  test('text that is not PGN does no harm', () => {
    expect(parsePgn('')).toEqual([]);
    expect(parsePgn('((((')).toEqual([]);
    expect(parsePgn('{ never closed')).toEqual([]);
    expect(parsePgn('[broken "tag')).toBeInstanceOf(Array);
    const start = performance.now();
    parsePgn('[a "'.repeat(50_000));
    parsePgn('{'.repeat(50_000));
    expect(performance.now() - start).toBeLessThan(3_000);
  });

  test('what is written is read back the same', () => {
    const [game] = parsePgn(LICHESS);
    const text = formatPgn(game!);
    expect(parsePgn(text)).toEqual([game]);
    expect(Math.max(...text.split('\n').map((line) => line.length))).toBeLessThanOrEqual(80);
  });
});

const play = (id: string, humanColor: 'w' | 'b', moves: string): Game =>
  moves.split(' ').reduce((game, uci) => game.play(uci, NOW), Game.start(id, humanColor, 'ROOK', '2026-12-28T09:30:00.000Z'));
const MATE = play('11111111-aaaa', 'b', 'f2f3 e7e5 g2g4 d8h4');
const RESIGNED = play('22222222-bbbb', 'w', 'e2e4 c7c5 g1f3').resign(NOW);

function reviewOf(game: Game): StoredReview {
  const verdicts = game.positions().map((position, ply): Verdict => (position.hasLegalMove()
    ? { evaluation: ply === 3 ? { kind: 'mate', moves: -1 } : { kind: 'cp', value: 34 - 57 * ply }, line: [toUci(position.legalMoves()[ply]!)] }
    : { evaluation: { kind: 'checkmate', winner: opposite(position.sideToMove) }, line: [] }));
  return {
    engine: 'Stockfish 19 Lite WASM', nodes: 500_000, verdicts,
    result: { completedAt: NOW, opening: null, bookPlies: 0, accuracy: gameAccuracy(verdicts.map(({ evaluation }) => evaluation)) },
  };
}

describe.each<[string, () => Promise<[GameRepository, ReviewRepository]>]>([
  ['SQLite', async () => {
    const database = nodeDatabase(new DatabaseSync(':memory:'));
    return [await SqliteGames.open(database), new SqliteReviews(database)];
  }],
  ['the browser', async () => {
    const storage = memoryStorage();
    return [new LocalGames(storage), new LocalReviews(storage)];
  }],
])('exporting and importing, with %s', (_, open) => {
  let exported: string;
  let games: GameRepository;
  let reviews: ReviewRepository;
  const run = (text: string, mine = true): Promise<ImportReport> => {
    const importer = new ImportGames(games, reviews, async () => ({ lookup: () => undefined }), () => NOW);
    return importer.run(importer.read(text).games, mine, () => undefined);
  };

  beforeEach(async () => {
    [games, reviews] = await open();
    await games.save(MATE.toRecord());
    await games.save(RESIGNED.toRecord());
    await reviews.put(MATE.id, reviewOf(MATE));
    exported = (await new ExportGames(games, reviews).all({})).pgn;
    [games, reviews] = await open(); // another phone
  });

  test('the games come back as they were, with their review', async () => {
    const report = await run(exported);
    expect([...report.added].sort()).toEqual([MATE.id, RESIGNED.id]);
    expect(await games.find(MATE.id)).toEqual(MATE.toRecord());
    expect(await games.find(RESIGNED.id)).toEqual(RESIGNED.toRecord());
    expect(await reviews.find(MATE.id)).toEqual(reviewOf(MATE));
    expect(exported.match(/\[%eval [-\d.#]+\]/g)).toHaveLength(4); // whole, never broken in two lines
    expect(await reviews.find(RESIGNED.id)).toBeUndefined();
    expect((await games.records()).ROOK).toEqual({ won: 1, lost: 1, drawn: 0 });
  });

  test('importing twice adds nothing, and a deleted game can come back without counting twice', async () => {
    await run(exported);
    expect((await run(exported)).known).toHaveLength(2);
    await games.delete(MATE.id);
    expect((await run(exported)).added).toEqual([MATE.id]);
    expect((await reviews.find(MATE.id))?.result).not.toBeNull();
    expect((await games.records()).ROOK).toEqual({ won: 1, lost: 1, drawn: 0 });
  });

  test('a review arrives for a game that was here without one', async () => {
    await games.save(MATE.toRecord());
    const report = await run(exported);
    expect(report.reviewed).toEqual([MATE.id]);
    expect((await reviews.find(MATE.id))?.verdicts).toHaveLength(5);
  });

  test("someone else's games do not count in the records", async () => {
    const report = await run(exported, false);
    expect(report.added).toHaveLength(2);
    expect((await games.records()).ROOK).toEqual({ won: 0, lost: 0, drawn: 0 });
    const imported = await games.finished({ bot: 'IMPORTED' }, 0, 10);
    expect(imported).toHaveLength(2);
    expect(imported.every(({ accuracy }) => accuracy === null)).toBe(true);
    expect(await games.finished({ bot: 'ROOK' }, 0, 10)).toEqual([]);
  });

  test('a review that is not whole is left out', async () => {
    const cut = exported.replace(/\[%line [^\]]+\]/, '');
    expect((await run(cut)).added).toHaveLength(2);
    expect(await reviews.find(MATE.id)).toBeUndefined();
  });

  test('a game from Lichess is kept with its players, and its evaluations are not taken for a review', async () => {
    const { added: [id] } = await run(LICHESS);
    const record = (await games.find(id!))!;
    expect(record.imported).toEqual({ white: 'Paul "The Pride" Morphy', black: 'Duke Karl', date: '1858.??.??', event: 'Paris', result: '1-0' });
    expect(record.outcome).toEqual({ winner: 'w', termination: 'OTHER' });
    expect(Game.restore(record).position.toFen()).toContain('rn1qkbnr/ppp2ppp/8/4p3/4P3/5Q2/PPP2PPP/RNB1KB1R');
    expect(await reviews.find(id!)).toBeUndefined();
    const [again] = parsePgn(await new ExportGames(games, reviews).one(id!));
    expect(again!.tags.get('White')).toBe('Paul "The Pride" Morphy');
    expect((await run(formatPgn(again!))).known).toEqual([id]);
  });

  test('over the board, repetition does not end a game by itself', async () => {
    const shuffle = 'Nf3 Nf6 Ng1 Ng8 '.repeat(3);
    const { added: [id] } = await run(`${shuffle} e4 e5 *`);
    const game = Game.restore((await games.find(id!))!);
    expect(game.moves).toHaveLength(14);
    expect(game.outcome).toBeNull();
    expect(await games.inProgress()).toEqual([]);
  });

  test('says what is wrong with each game, and imports the others', async () => {
    const { added, failures } = await run(`1. e4 e5 2. Nf6 *
      [White "Nobody"] *
      [FEN "4k3/8/8/8/8/8/8/4K2R w K - 0 1"] 1. O-O *
      1. d4 d5 *`);
    expect(added).toHaveLength(1);
    expect(failures).toEqual([
      { number: 1, problem: 'BAD_MOVE', move: '2. Nf6' },
      { number: 2, problem: 'NO_MOVES', move: '' },
      { number: 3, problem: 'OTHER_START', move: '' },
    ]);
  });
});

test('version 0.3 games survive the change of tables', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE game (id TEXT PRIMARY KEY NOT NULL, human_color TEXT NOT NULL, bot TEXT NOT NULL, started_at TEXT NOT NULL,
      finished_at TEXT, result TEXT, termination TEXT, moves TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0);
    CREATE INDEX game_finished_at ON game (finished_at);
    CREATE TABLE review (game_id TEXT PRIMARY KEY NOT NULL, engine TEXT NOT NULL, nodes INTEGER NOT NULL, started_at TEXT NOT NULL,
      completed_at TEXT, opening_eco TEXT, opening_name TEXT, book_plies INTEGER, white_accuracy REAL, black_accuracy REAL);
    CREATE TABLE verdict (game_id TEXT NOT NULL, ply INTEGER NOT NULL, evaluation TEXT NOT NULL, line TEXT NOT NULL, PRIMARY KEY (game_id, ply));
    INSERT INTO game VALUES ('a', 'b', 'ROOK', '${NOW}', '${NOW}', 'won', 'CHECKMATE', 'f2f3 e7e5 g2g4 d8h4', 0),
      ('gone', 'w', 'PAWN', '${NOW}', '${NOW}', 'lost', 'CHECKMATE', '', 1), ('open', 'w', 'QUEEN', '${NOW}', NULL, NULL, NULL, 'e2e4', 0);
    INSERT INTO review VALUES ('a', 'E', 500000, '${NOW}', '${NOW}', NULL, NULL, 0, 10, 90);
    PRAGMA user_version = 2`);
  const games = await SqliteGames.open(nodeDatabase(db));
  expect((await games.finished({}, 0, 10)).map(({ id, accuracy }) => [id, accuracy])).toEqual([['a', 90]]);
  expect((await games.inProgress()).map(({ id }) => id)).toEqual(['open']);
  expect((await games.records()).PAWN.lost).toBe(1);
});
