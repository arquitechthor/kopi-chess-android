import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { afterAll, expect, test } from 'vitest';
import { evaluate } from '../src/adapters/bots/evaluation';
import { searchMove } from '../src/adapters/bots/searchBot';
import { KopiBots } from '../src/adapters/bots/kopiBots';
import { pawnMove } from '../src/adapters/bots/pawnBot';
import { REVIEW_SETTINGS } from '../src/adapters/stockfish/profiles';
import { UciEngine, type UciTransport } from '../src/adapters/stockfish/uciEngine';
import { Position } from '../src/domain/chess/position';
import { toUci } from '../src/domain/chess/types';
import { BOTS, Game } from '../src/domain/game/game';

const STOCKFISH = fileURLToPath(new URL('../node_modules/stockfish/bin/stockfish-19-lite-single.js', import.meta.url));

/** The very engine of the app, run by Node instead of a Web Worker. */
function processTransport(): UciTransport {
  const child = spawn(process.execPath, [STOCKFISH]);
  const lines = createInterface({ input: child.stdout });
  return {
    send: (line) => void child.stdin.write(`${line}\n`),
    onLine: (listener) => void lines.on('line', listener),
    onError: (listener) => void child.on('exit', () => listener(new Error('exited'))),
    close: () => void child.kill(),
  };
}

const opened: UciTransport[] = [];
const engine = new UciEngine(() => {
  const transport = processTransport();
  opened.push(transport);
  return transport;
});
afterAll(() => opened.forEach((transport) => transport.close()));

const MATE_IN_ONE = '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1';

test('PAWN prefers captures', () => {
  const position = Position.fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1');
  let captures = 0;
  for (let i = 0; i < 700; i++) if (toUci(pawnMove(position, () => i / 700)) === 'e4d5') captures++;
  expect(captures).toBe(700 * 4 / (position.legalMoves().length + 3)); // weight 4 against 1 each
});

test('a bot that looks ahead mates in one, takes what hangs and does not hang its queen', () => {
  const random = (): number => 0;
  expect(toUci(searchMove(Position.fromFen(MATE_IN_ONE), random))).toBe('a1a8');
  expect(toUci(searchMove(Position.fromFen('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1'), random))).toBe('e4d5');
  expect(toUci(searchMove(Position.fromFen('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1'), random))).not.toBe('d2d6');
});

test('the evaluation is the same for both colours', () => {
  expect(evaluate(Position.initial())).toBe(0);
  const white = Position.fromFen('4k3/8/8/8/3N4/8/P7/4K3 w - - 0 1');
  const black = Position.fromFen('4k3/p7/8/3n4/8/8/8/4K3 b - - 0 1');
  expect(evaluate(white)).toBe(evaluate(black));
});

test('Stockfish starts, finds the mate and carries out the review search', async () => {
  expect(await engine.start()).toContain('Stockfish 19');
  expect(await new KopiBots(engine).chooseMove(Position.fromFen(MATE_IN_ONE), 'QUEEN')).toBeTruthy();
  const { bestMove, lines } = await engine.search({ fen: MATE_IN_ONE, clean: true, ...REVIEW_SETTINGS });
  expect(bestMove).toBe('a1a8');
  expect(lines[0]).toEqual({ score: 'mate', value: 1, pv: ['a1a8'] });
});

test('an engine that dies is replaced', async () => {
  const bots = new KopiBots(engine);
  await engine.start();
  const before = opened.length;
  opened[before - 1]!.close();
  expect(Position.initial().findMove(await bots.chooseMove(Position.initial(), 'QUEEN'))).toBeDefined();
  expect(opened).toHaveLength(before + 1);
});

test('KNIGHT and BISHOP get distracted as often as their level says', async () => {
  const position = Position.fromFen(MATE_IN_ONE);
  const mates = async (bot: 'KNIGHT' | 'BISHOP'): Promise<number> => {
    let count = 0;
    for (let i = 0; i < 100; i++) {
      let first = true;
      // The first draw decides whether it slips; the others are low, so a slip plays the first move of the list.
      const bots = new KopiBots(engine, () => {
        const draw = first ? i / 100 : 0;
        first = false;
        return draw;
      });
      if (await bots.chooseMove(position, bot) === 'a1a8') count++;
    }
    return count;
  };
  expect(await mates('KNIGHT')).toBe(50);
  expect(await mates('BISHOP')).toBe(82);
});

test('every bot plays legal moves, ten in a row', async () => {
  const bots = new KopiBots(engine);
  for (const bot of BOTS) {
    let game = Game.start('g', 'w', bot, 'now');
    for (let i = 0; i < 10 && !game.isOver; i++) game = game.play(await bots.chooseMove(game.position, bot), 'now');
    expect(game.moves.length, bot).toBeGreaterThan(0);
  }
});
