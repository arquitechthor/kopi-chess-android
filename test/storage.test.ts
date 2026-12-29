import { DatabaseSync } from 'node:sqlite';
import { describe, expect, test } from 'vitest';
import type { Database } from '../src/adapters/storage/database';
import { LocalGames } from '../src/adapters/storage/localGames';
import { openSqliteGames } from '../src/adapters/storage/openGames';
import { SqliteGames } from '../src/adapters/storage/sqliteGames';
import { PlayGames } from '../src/application/playGames';
import type { GameRepository } from '../src/application/ports';
import { Game, type BotProfile } from '../src/domain/game/game';

/** Node's SQLite behind the same port as Android's. */
function nodeDatabase(db = new DatabaseSync(':memory:')): Database {
  return {
    query: async (sql, params = []) => db.prepare(sql).all(...params) as Record<string, string | number | null>[],
    write: async (statements) => {
      db.exec('BEGIN');
      try {
        for (const { sql, params } of statements) db.prepare(sql).run(...params);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}

const at = (minute: number): string => new Date(Date.UTC(2026, 11, 28, 18, minute)).toISOString();
const MATE = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
const SHUFFLE = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
const finished = (id: string, minute: number, humanColor: 'w' | 'b', bot: BotProfile, moves: string[]): Game =>
  moves.reduce((game, uci) => game.play(uci, at(minute)), Game.start(id, humanColor, bot, at(minute)));

describe.each<[string, () => Promise<GameRepository>]>([
  ['SQLite', () => SqliteGames.open(nodeDatabase())],
  ['the browser', async () => new LocalGames(memoryStorage())],
])('games in %s', (_, open) => {
  async function filled(): Promise<GameRepository> {
    const games = await open();
    for (const game of [
      finished('won', 1, 'b', 'ROOK', MATE),
      finished('lost', 2, 'w', 'ROOK', MATE),
      finished('drawn', 3, 'w', 'PAWN', [...SHUFFLE, ...SHUFFLE]),
      finished('open', 4, 'w', 'ROOK', ['e2e4']),
      Game.start('resigned', 'w', 'ROOK', at(5)).resign(at(5)),
    ]) await games.save(game.toRecord());
    return games;
  }
  const ids = (list: readonly { id: string }[]): string[] => list.map(({ id }) => id);

  test('come back as they were saved', async () => {
    const games = await filled();
    for (const game of [finished('won', 1, 'b', 'ROOK', MATE), finished('drawn', 3, 'w', 'PAWN', [...SHUFFLE, ...SHUFFLE]),
      Game.start('resigned', 'w', 'ROOK', at(5)).resign(at(5)), finished('open', 4, 'w', 'ROOK', ['e2e4'])]) {
      expect(await games.find(game.id)).toEqual(game.toRecord());
    }
    expect(await games.find('nothing')).toBeUndefined();
  });

  test('are listed newest first, filtered and in pages', async () => {
    const games = await filled();
    expect(ids(await games.inProgress())).toEqual(['open']);
    expect(ids(await games.finished({}, 0, 10))).toEqual(['resigned', 'drawn', 'lost', 'won']);
    expect(ids(await games.finished({}, 1, 2))).toEqual(['drawn', 'lost']);
    expect(ids(await games.finished({ bot: 'ROOK' }, 0, 10))).toEqual(['resigned', 'lost', 'won']);
    expect(ids(await games.finished({ bot: 'ROOK', result: 'won' }, 0, 10))).toEqual(['won']);
  });

  test('deleting one keeps the record against the bot', async () => {
    const games = await filled();
    const before = await games.records();
    expect(before.ROOK).toEqual({ won: 1, lost: 2, drawn: 0 });
    expect(before.PAWN).toEqual({ won: 0, lost: 0, drawn: 1 });
    await games.delete('lost');
    expect(await games.find('lost')).toBeUndefined();
    expect(ids(await games.finished({}, 0, 10))).toEqual(['resigned', 'drawn', 'won']);
    expect(await games.records()).toEqual(before);
  });

  test('every move is saved, and a late bot answer is dropped', async () => {
    const games = await open();
    const play = new PlayGames({ chooseMove: async () => 'e7e5' }, games, () => at(9), () => 'id-1');
    let game = await play.humanMove(await play.start('w', 'QUEEN'), 'e2e4');
    expect(await play.botMove(game, () => false)).toBeNull();
    expect((await play.find('id-1'))!.moves).toHaveLength(1);
    game = (await play.botMove(game, () => true))!;
    expect((await play.inProgress()).map((other) => other.position.toFen())).toEqual([game.position.toFen()]);
    await play.resign(game);
    expect(await play.inProgress()).toEqual([]);
  });
});

test('games from version 0.1 move to SQLite once', async () => {
  const storage = memoryStorage();
  const { outcome: _, ...first } = finished('old', 1, 'w', 'ROOK', MATE).toRecord(); // the first build kept no outcome
  storage.setItem('kopi-chess.games.v1', JSON.stringify([first, { id: 'broken', moves: ['e2e5'] }]));
  const db = new DatabaseSync(':memory:');
  await openSqliteGames(nodeDatabase(db), new LocalGames(storage));
  expect(storage.getItem('kopi-chess.games.v1')).toBeNull();
  const again = await openSqliteGames(nodeDatabase(db), new LocalGames(storage));
  expect((await again.finished({}, 0, 10)).map(({ id }) => id)).toEqual(['old']);
  expect((await again.records()).ROOK.lost).toBe(1);
});
