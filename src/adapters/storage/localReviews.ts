import type { ReviewRepository, ReviewResult, StoredReview } from '../../application/ports';
import type { Verdict } from '../../domain/analysis/review';

const KEY = 'kopi-chess.reviews.v1';

/** Reviews in the browser's storage, for `npm run dev` only. */
export class LocalReviews implements ReviewRepository {
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {}

  async find(gameId: string): Promise<StoredReview | undefined> {
    return this.all()[gameId];
  }

  async begin(gameId: string, engine: string, nodes: number): Promise<void> {
    this.change(gameId, () => ({ engine, nodes, verdicts: [], result: null }));
  }

  async addVerdict(gameId: string, ply: number, verdict: Verdict): Promise<void> {
    this.change(gameId, (review) => ({ ...review!, verdicts: [...review!.verdicts.slice(0, ply), verdict] }));
  }

  async complete(gameId: string, result: ReviewResult): Promise<void> {
    this.change(gameId, (review) => ({ ...review!, result }));
  }

  async put(gameId: string, review: StoredReview): Promise<void> {
    this.change(gameId, () => review);
  }

  async unfinished(): Promise<readonly string[]> {
    return Object.entries(this.all()).filter(([, review]) => !review.result).map(([gameId]) => gameId);
  }

  all(): Record<string, StoredReview> {
    return JSON.parse(this.storage.getItem(KEY) ?? '{}') as Record<string, StoredReview>;
  }

  delete(gameId: string): void {
    const { [gameId]: _, ...rest } = this.all();
    this.storage.setItem(KEY, JSON.stringify(rest));
  }

  private change(gameId: string, next: (review: StoredReview | undefined) => StoredReview): void {
    const reviews = this.all();
    this.storage.setItem(KEY, JSON.stringify({ ...reviews, [gameId]: next(reviews[gameId]) }));
  }
}
