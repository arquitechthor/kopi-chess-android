import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { LocalGames } from '../src/adapters/storage/localGames';
import { LocalReviews } from '../src/adapters/storage/localReviews';
import { SqliteGames } from '../src/adapters/storage/sqliteGames';
import { SqliteReviews } from '../src/adapters/storage/sqliteReviews';
import type { GameRepository, ReviewEngine, ReviewRepository } from '../src/application/ports';
import { ReviewGames } from '../src/application/reviewGames';
import { gameAccuracy, moveAccuracy } from '../src/domain/analysis/accuracy';
import { formatEvaluation, parseEvaluation, winPercent, type Evaluation } from '../src/domain/analysis/evaluation';
import { reviewMove, type Verdict } from '../src/domain/analysis/review';
import { Position } from '../src/domain/chess/position';
import { parseSan } from '../src/domain/chess/san';
import { Game } from '../src/domain/game/game';
import { memoryStorage, nodeDatabase } from './support';

const cp = (value: number): Evaluation => ({ kind: 'cp', value });
const mate = (moves: number): Evaluation => ({ kind: 'mate', moves });

// The expected numbers are the ones kopi-chess's Java tests use.
test('move accuracy', () => {
  expect(moveAccuracy(60, 60)).toBe(100);
  expect(moveAccuracy(60, 70)).toBe(100);
  expect(moveAccuracy(60, 50)).toBeCloseTo(63.582619, 5);
  expect(moveAccuracy(winPercent(cp(70), 'w'), winPercent(cp(-986), 'w'))).toBeCloseTo(6.735182, 5);
  expect(moveAccuracy(100, 0)).toBe(0);
});

test('game accuracy: perfect play, one blunder, and a side that never moved', () => {
  expect(gameAccuracy([cp(20), cp(20), cp(20)])).toEqual({ w: 100, b: 100 });
  const { w, b } = gameAccuracy([cp(20), cp(20), cp(20), cp(-900), cp(-900)]);
  expect(w).toBeLessThan(50);
  expect(b).toBe(100);
  expect(gameAccuracy([cp(20), cp(20)]).b).toBeNull();
});

test('what each move is worth', () => {
  const start = Position.initial();
  const category = (before: Evaluation, after: Evaluation, played = 'a2a3', inBook = false): string =>
    reviewMove(start, played, { evaluation: before, line: ['e2e4'] }, { evaluation: after, line: ['e7e5'] }, inBook).category;
  expect(category(cp(30), cp(-900), 'e2e4')).toBe('BEST'); // the engine's own move
  expect(category(cp(30), cp(28))).toBe('BEST');
  expect(category(cp(30), cp(0))).toBe('GOOD');
  expect(category(cp(30), cp(-50))).toBe('INACCURACY');
  expect(category(cp(30), cp(-100))).toBe('MISTAKE');
  expect(category(cp(30), cp(-200))).toBe('BLUNDER');
  expect(category(cp(30), cp(-200), 'a2a3', true)).toBe('BOOK');
  expect(category(mate(3), cp(900))).toBe('MISSED_MATE');
  expect(category(mate(3), mate(8))).toBe('BEST'); // a longer mate is still a mate
  expect(category(mate(9), cp(900))).toBe('GOOD'); // too long to blame anyone
  expect(category(mate(-3), { kind: 'checkmate', winner: 'b' })).toBe('BEST');
});

test('evaluations survive being stored', () => {
  for (const evaluation of [cp(-34), cp(0), mate(-3), { kind: 'checkmate', winner: 'b' }] as const) {
    expect(parseEvaluation(formatEvaluation(evaluation))).toEqual(evaluation);
  }
  expect(() => parseEvaluation('mate 0')).toThrow();
});

test('SAN is read back', () => {
  const read = (fen: string, san: string): string | undefined => {
    const move = parseSan(Position.fromFen(fen), san);
    return move.kind === 'quiet' || move.kind === 'capture' ? move.promotion ?? move.kind : move.kind;
  };
  expect(read('4k3/8/8/8/8/8/8/4K2R w K - 0 1', '0-0')).toBe('castleK');
  expect(read('3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'exd8=Q+')).toBe('q');
  expect(read('3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'ed8N')).toBe('n');
  expect(() => read('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'Nd2')).toThrow('Ambiguous');
  expect(() => read('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'Qd2')).toThrow('No such move');
});

describe.each<[string, () => Promise<[GameRepository, ReviewRepository]>]>([
  ['SQLite', async () => {
    const database = nodeDatabase(new DatabaseSync(':memory:'));
    return [await SqliteGames.open(database), new SqliteReviews(database)];
  }],
  ['the browser', async () => {
    const storage = memoryStorage();
    return [new LocalGames(storage), new LocalReviews(storage)];
  }],
])('reviewing, with %s', (_, open) => {
  let games: GameRepository;
  let reviews: ReviewRepository;
  let asked: string[];
  let analyse: (position: Position) => Promise<Verdict>;
  const NOW = '2026-12-29T12:00:00.000Z';
  const engine = (name = 'Fake 1'): ReviewEngine => ({
    nodes: 500_000,
    name: async () => name,
    analyse: (position) => {
      asked.push(position.toFen());
      return analyse(position);
    },
    close: () => undefined,
  });
  const reviewer = (by = engine()): ReviewGames =>
    new ReviewGames(games, reviews, by, async () => ({ lookup: () => undefined }), () => NOW, () => undefined);
  const settled = (review: ReviewGames, id: string): Promise<void> =>
    vi.waitFor(() => expect(['idle', 'failed']).toContain(review.status(id)));

  beforeEach(async () => {
    [games, reviews] = await open();
    asked = [];
    analyse = async (position) => ({ evaluation: cp(20), line: [position.legalMoves()].map(() => 'e2e4') });
    const game = ['f2f3', 'e7e5', 'g2g4', 'd8h4'].reduce((g, uci) => g.play(uci, NOW), Game.start('g', 'w', 'ROOK', NOW));
    await games.save(game.toRecord());
  });

  test('a finished review is kept and never done again', async () => {
    const review = reviewer();
    review.request('g');
    await settled(review, 'g');
    const stored = await review.find('g');
    expect(asked).toHaveLength(4); // the last position is mate: nothing to search
    expect(stored?.verdicts[4]?.evaluation).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(stored?.result?.completedAt).toBe(NOW);
    expect((await games.finished({}, 0, 1))[0]?.accuracy).toBeCloseTo(stored!.result!.accuracy.w!, 9);

    const again = reviewer();
    again.request('g');
    await settled(again, 'g');
    await again.resume();
    expect(asked).toHaveLength(4);
  });

  test('one cut short goes on where it was', async () => {
    const working = analyse;
    analyse = (position) => (asked.length <= 2 ? working(position) : Promise.reject(new Error('gone')));
    const first = reviewer();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    first.request('g');
    await settled(first, 'g');
    expect(first.status('g')).toBe('failed');
    expect((await first.find('g'))?.verdicts).toHaveLength(2);

    analyse = working;
    asked = [];
    const second = reviewer();
    await second.resume();
    await settled(second, 'g');
    expect(asked).toHaveLength(2);
    expect((await second.find('g'))?.result).not.toBeNull();
  });

  test('half a review by another engine is started over', async () => {
    await reviews.begin('g', 'Fake 0', 500_000, NOW);
    await reviews.addVerdict('g', 0, { evaluation: cp(1), line: ['e2e4'] });
    const review = reviewer();
    await review.resume();
    await settled(review, 'g');
    expect(asked).toHaveLength(4);
    expect((await review.find('g'))?.engine).toBe('Fake 1');
  });

  test('deleting the game stops its review and takes it away', async () => {
    let answer = (_: Verdict): void => undefined;
    analyse = () => new Promise((resolve) => { answer = resolve; });
    const review = reviewer();
    review.request('g');
    await vi.waitFor(() => expect(asked).toHaveLength(1));
    review.cancel('g');
    await games.delete('g');
    answer({ evaluation: cp(0), line: ['e2e4'] });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(await review.find('g')).toBeUndefined();
    expect(await reviews.unfinished()).toEqual([]);
  });
});
