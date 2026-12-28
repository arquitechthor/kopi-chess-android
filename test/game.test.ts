import { expect, test } from 'vitest';
import { LocalGames } from '../src/adapters/storage/localGames';
import { PlayGames } from '../src/application/playGames';
import { Position } from '../src/domain/chess/position';
import { toSan } from '../src/domain/chess/san';
import { Game } from '../src/domain/game/game';
import { localSan, MESSAGES } from '../src/ui/i18n';

const NOW = '2026-12-28T18:00:00.000Z';
const played = (...moves: string[]): Game =>
  moves.reduce((game, uci) => game.play(uci, NOW), Game.start('g', 'w', 'PAWN', NOW));

test('mate ends the game', () => {
  const game = played('f2f3', 'e7e5', 'g2g4', 'd8h4');
  expect(game.outcome).toEqual({ winner: 'b', termination: 'CHECKMATE' });
  expect(game.moves.map((move) => move.san)).toEqual(['f3', 'e5', 'g4', 'Qh4#']);
  expect(game.finishedAt).toBe(NOW);
  expect(() => game.play('a2a3', NOW)).toThrow();
});

test('the third repetition is a draw', () => {
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  expect(played(...shuffle).isOver).toBe(false);
  expect(played(...shuffle, ...shuffle).outcome).toEqual({ winner: null, termination: 'THREEFOLD_REPETITION' });
});

test('stalemate is a draw (the shortest known one)', () => {
  const game = played('e2e3', 'a7a5', 'd1h5', 'a8a6', 'h5a5', 'h7h5', 'h2h4', 'a6h6', 'a5c7', 'f7f6', 'c7d7', 'e8f7',
    'd7b7', 'd8d3', 'b7b8', 'd3h7', 'b8c8', 'f7g6', 'c8e6');
  expect(game.outcome).toEqual({ winner: null, termination: 'STALEMATE' });
});

test('insufficient material', () => {
  const insufficient = (placement: string): boolean => Position.fromFen(`${placement} w - - 0 1`).isInsufficientMaterial();
  expect(insufficient('4k3/8/8/8/8/8/8/4K3')).toBe(true);
  expect(insufficient('4k3/8/8/8/8/8/8/4KN2')).toBe(true);
  expect(insufficient('4kb2/8/8/8/8/8/8/2B1K3')).toBe(true); // both on dark squares
  expect(insufficient('2b1k3/8/8/8/8/8/8/2B1K3')).toBe(false);
  expect(insufficient('4k3/8/8/8/8/8/8/3NKN2')).toBe(false);
  expect(insufficient('4k3/8/8/8/8/8/P7/4K3')).toBe(false);
});

test('SAN: disambiguation, castling, promotion and en passant', () => {
  const san = (fen: string, uci: string): string => {
    const position = Position.fromFen(fen);
    return toSan(position, position.findMove(uci)!);
  };
  expect(san('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'b1d2')).toBe('Nbd2');
  expect(san('4k3/8/8/R7/8/8/8/R3K3 w - - 0 1', 'a1a3')).toBe('R1a3');
  expect(san('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'e1g1')).toBe('O-O');
  expect(san('r3k3/8/8/8/8/8/8/4K3 b q - 0 1', 'e8c8')).toBe('O-O-O');
  expect(san('3r2k1/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7d8q')).toBe('exd8=Q+');
  expect(san('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5d6')).toBe('exd6');
});

test('a saved game comes back as it was', () => {
  const game = played('e2e4', 'e7e5', 'g1f3');
  const restored = Game.restore(JSON.parse(JSON.stringify(game.toRecord())));
  expect(restored.position.toFen()).toBe(game.position.toFen());
  expect(restored.toRecord()).toEqual(game.toRecord());
  const resigned = game.resign(NOW);
  expect(Game.restore(resigned.toRecord()).outcome).toEqual({ winner: 'b', termination: 'RESIGNATION' });
});

test('moves are saved as they are played, and a late bot answer is dropped', async () => {
  const data = new Map<string, string>();
  const games = new LocalGames({ getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) });
  const play = new PlayGames({ chooseMove: async () => 'e7e5' }, games, () => NOW, () => 'id-1');

  let game = play.start('w', 'QUEEN');
  game = play.humanMove(game, 'e2e4');
  expect(await play.botMove(game, () => false)).toBeNull();
  expect(play.find('id-1')!.moves).toHaveLength(1);
  game = (await play.botMove(game, () => true))!;
  expect(play.inProgress().map((other) => other.position.toFen())).toEqual([game.position.toFen()]);
  play.resign(game);
  expect(play.inProgress()).toEqual([]);
  expect(games.all()).toHaveLength(1);
});

test('the record against each bot counts finished games only', () => {
  const data = new Map<string, string>();
  const games = new LocalGames({ getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) });
  const play = new PlayGames({ chooseMove: async () => '' }, games, () => NOW, () => String(data.size));
  const save = (id: string, humanColor: 'w' | 'b', moves: string[]): void =>
    games.save(moves.reduce((game, uci) => game.play(uci, NOW), Game.start(id, humanColor, 'ROOK', NOW)).toRecord());
  const mate = ['f2f3', 'e7e5', 'g2g4', 'd8h4'];
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8'];
  save('won', 'b', mate);
  save('lost', 'w', mate);
  save('drawn', 'w', [...shuffle, ...shuffle]);
  save('unfinished', 'w', ['e2e4']);
  games.save(Game.start('resigned', 'w', 'ROOK', NOW).resign(NOW).toRecord());
  expect(play.records().ROOK).toEqual({ won: 1, lost: 2, drawn: 1 });
  expect(play.records().PAWN).toEqual({ won: 0, lost: 0, drawn: 0 });
});

test('Spanish piece letters, and the same placeholders in both languages', () => {
  expect(localSan('Nf3', 'es')).toBe('Cf3');
  expect(localSan('exd8=Q+', 'es')).toBe('exd8=D+');
  expect(localSan('O-O', 'es')).toBe('O-O');
  expect(localSan('Bb5', 'es')).toBe('Ab5');
  const holes = (text: string): string[] => (text.match(/\{\d\}/g) ?? []).sort();
  for (const key of Object.keys(MESSAGES.en) as (keyof typeof MESSAGES.en)[]) {
    expect(holes(MESSAGES.es[key]), key).toEqual(holes(MESSAGES.en[key]));
  }
});
