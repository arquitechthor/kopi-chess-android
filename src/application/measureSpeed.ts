import { Position } from '../domain/chess/position';

/** One deep search, as the review will do for every position of a game. */
export interface DeepSearch {
  readonly nodes: number;
  name(): Promise<string>;
  /** Searches one position with the review's budget. */
  analyse(position: Position): Promise<unknown>;
  /** Ends the engine, and the search it may be running. */
  close(): void;
}

export interface SpeedResult {
  readonly secondsPerPosition: number;
  /** For a 40-move game: 81 positions. */
  readonly secondsPerGame: number;
}

const POSITIONS_IN_40_MOVES = 81;

/** An opening, two middlegames with tactics and an endgame. */
export const SAMPLE = [
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10',
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
];

/** Times the review's search on this phone. */
export async function measureSpeed(
  search: Pick<DeepSearch, 'analyse'>, clock: () => number, onProgress: (done: number, total: number) => void,
): Promise<SpeedResult> {
  const started = clock();
  for (const [index, fen] of SAMPLE.entries()) {
    onProgress(index, SAMPLE.length);
    await search.analyse(Position.fromFen(fen));
  }
  onProgress(SAMPLE.length, SAMPLE.length);
  const secondsPerPosition = (clock() - started) / 1000 / SAMPLE.length;
  return { secondsPerPosition, secondsPerGame: secondsPerPosition * POSITIONS_IN_40_MOVES };
}
