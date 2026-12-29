import { gameAccuracy } from '../domain/analysis/accuracy';
import type { Verdict } from '../domain/analysis/review';
import type { Position } from '../domain/chess/position';
import { opposite } from '../domain/chess/types';
import { Game } from '../domain/game/game';
import type { GameRepository, Opening, OpeningBook, ReviewEngine, ReviewRepository, StoredReview } from './ports';

export type ReviewStatus = 'idle' | 'queued' | 'running' | 'failed';

/** How many times in a row a position is tried: a phone that slept can time a search out. */
const ATTEMPTS = 3;

/**
 * Reviews finished games, one at a time, in the order they are asked for.
 * Every position is saved as it is done: a review goes on where it was after
 * the app is closed, and a finished one is never done again.
 */
export class ReviewGames {
  private readonly queue: string[] = [];
  private readonly failed = new Set<string>();
  private readonly listeners = new Set<(gameId: string) => void>();
  private running: string | null = null;
  private working = false;

  constructor(
    private readonly games: GameRepository,
    private readonly reviews: ReviewRepository,
    private readonly engine: ReviewEngine,
    private readonly loadBook: () => Promise<OpeningBook>,
    private readonly now: () => string,
    /** Told when work starts and ends, to keep the screen on meanwhile. */
    private readonly onWorking: (working: boolean) => void,
  ) {}

  find(gameId: string): Promise<StoredReview | undefined> {
    return this.reviews.find(gameId);
  }

  status(gameId: string): ReviewStatus {
    if (this.running === gameId) return 'running';
    if (this.queue.includes(gameId)) return 'queued';
    return this.failed.has(gameId) ? 'failed' : 'idle';
  }

  /** Calls back with the game's id whenever its review moves on. Returns how to stop. */
  listen(listener: (gameId: string) => void): () => void {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  }

  request(gameId: string): void {
    if (this.running === gameId || this.queue.includes(gameId)) return;
    this.failed.delete(gameId);
    this.queue.push(gameId);
    this.tell(gameId);
    void this.work();
  }

  /** Goes on with the reviews that were under way when the app was closed. */
  async resume(): Promise<void> {
    for (const gameId of await this.reviews.unfinished()) this.request(gameId);
  }

  /** Before deleting a game: its review stops, and nothing more is saved for it. */
  cancel(gameId: string): void {
    const index = this.queue.indexOf(gameId);
    if (index >= 0) this.queue.splice(index, 1);
    if (this.running === gameId) {
      this.running = null;
      this.engine.close();
    }
  }

  private async work(): Promise<void> {
    if (this.working) return;
    this.working = true;
    this.onWorking(true);
    for (let gameId = this.queue.shift(); gameId; gameId = this.queue.shift()) {
      this.running = gameId;
      try {
        await this.review(gameId);
      } catch (error) {
        if (this.running === gameId) {
          console.error('review failed', error);
          this.failed.add(gameId);
        }
      }
      this.running = null;
      this.tell(gameId);
    }
    this.engine.close();
    this.working = false;
    this.onWorking(false);
  }

  private async review(gameId: string): Promise<void> {
    const record = await this.games.find(gameId);
    if (!record?.finishedAt || record.moves.length === 0) return;
    const engineName = await this.engine.name();
    let stored = await this.reviews.find(gameId);
    if (stored?.result) return;
    const cancelled = (): boolean => this.running !== gameId;
    if (cancelled()) return;
    if (!stored || stored.engine !== engineName || stored.nodes !== this.engine.nodes) {
      // Half a review by another engine cannot be mixed with this one's.
      await this.reviews.begin(gameId, engineName, this.engine.nodes, this.now());
      stored = undefined;
    }
    this.tell(gameId);

    const positions = Game.restore(record).positions();
    const verdicts = [...(stored?.verdicts ?? [])];
    while (verdicts.length < positions.length) {
      const verdict = await this.verdictOn(positions[verdicts.length]!, cancelled);
      if (cancelled()) return;
      await this.reviews.addVerdict(gameId, verdicts.length, verdict);
      verdicts.push(verdict);
      this.tell(gameId);
    }

    const book = await this.loadBook();
    if (cancelled()) return;
    await this.reviews.complete(gameId, {
      completedAt: this.now(),
      ...openingOf(positions, book),
      accuracy: gameAccuracy(verdicts.map(({ evaluation }) => evaluation)),
    });
    console.info(`review done: ${verdicts.length} positions by ${engineName}`);
  }

  private async verdictOn(position: Position, cancelled: () => boolean): Promise<Verdict> {
    if (!position.hasLegalMove()) {
      return {
        evaluation: position.isInCheck()
          ? { kind: 'checkmate', winner: opposite(position.sideToMove) }
          : { kind: 'cp', value: 0 },
        line: [],
      };
    }
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.engine.analyse(position);
      } catch (error) {
        if (attempt === ATTEMPTS || cancelled()) throw error;
      }
    }
  }

  private tell(gameId: string): void {
    for (const listener of this.listeners) listener(gameId);
  }
}

/**
 * The last named position is the game's opening; a move is in the book while
 * every position so far has a name.
 */
export function openingOf(positions: readonly Position[], book: OpeningBook): { opening: Opening | null; bookPlies: number } {
  const named = positions.slice(1).map((position) => book.lookup(position));
  const end = named.findIndex((opening) => !opening);
  return {
    opening: named.filter((opening) => opening).pop() ?? null,
    bookPlies: end < 0 ? named.length : end,
  };
}
