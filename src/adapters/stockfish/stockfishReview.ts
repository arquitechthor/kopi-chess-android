import type { ReviewEngine } from '../../application/ports';
import type { Verdict } from '../../domain/analysis/review';
import type { Position } from '../../domain/chess/position';
import { REVIEW_NODES, REVIEW_SETTINGS } from './profiles';
import type { UciEngine } from './uciEngine';

/** Enough to show; the rest of a long line means little. */
const LINE_LENGTH = 10;

/** Stockfish at full strength. It needs an engine of its own: a game must not wait behind a review. */
export class StockfishReview implements ReviewEngine {
  readonly nodes = REVIEW_NODES;

  constructor(private readonly engine: UciEngine) {}

  name(): Promise<string> {
    return this.engine.start();
  }

  async analyse(position: Position): Promise<Verdict> {
    const { lines } = await this.engine.search({ fen: position.toFen(), clean: true, ...REVIEW_SETTINGS });
    const line = lines[0];
    if (!line || !position.findMove(line.pv[0]!) || (line.score === 'mate' && line.value === 0)) {
      throw new Error(`No usable verdict on ${position.toFen()}`);
    }
    const forWhite = position.sideToMove === 'w' ? line.value : -line.value;
    return {
      evaluation: line.score === 'cp' ? { kind: 'cp', value: forWhite || 0 } : { kind: 'mate', moves: forWhite },
      line: line.pv.slice(0, LINE_LENGTH),
    };
  }

  close(): void {
    this.engine.close();
  }
}
