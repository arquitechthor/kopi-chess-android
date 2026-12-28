import { expect, test } from 'vitest';
import { perft } from '../src/domain/chess/moves';
import { Position } from '../src/domain/chess/position';

// Reference counts from https://www.chessprogramming.org/Perft_Results, the
// same ones kopi-chess checks its Java rules with.
const INITIAL = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

test.each([
  ['initial', INITIAL, 1, 20],
  ['initial', INITIAL, 2, 400],
  ['initial', INITIAL, 3, 8_902],
  ['initial', INITIAL, 4, 197_281],
  ['kiwipete', KIWIPETE, 1, 48],
  ['kiwipete', KIWIPETE, 2, 2_039],
  ['kiwipete', KIWIPETE, 3, 97_862],
  ['position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43_238],
  ['position 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674_624],
  ['position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9_467],
  ['position 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422_333],
  ['position 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62_379],
  ['position 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89_890],
])('%s (%s) at depth %i has %i nodes', (_, fen, depth, nodes) => {
  expect(perft(Position.fromFen(fen), depth)).toBe(nodes);
});

test('FEN survives a round trip, and nonsense is refused', () => {
  expect(Position.fromFen(KIWIPETE).toFen()).toBe(KIWIPETE);
  for (const fen of ['', 'x', INITIAL.replace('K', 'Q'), INITIAL.replace('8', '9'), INITIAL.replace(' w ', ' z ')]) {
    expect(() => Position.fromFen(fen)).toThrow();
  }
});
