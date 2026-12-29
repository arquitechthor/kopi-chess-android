import type { Evaluation } from '../domain/analysis/evaluation';
import type { Verdict } from '../domain/analysis/review';
import { formatPgn, type PgnResult } from '../domain/chess/pgn';
import { Game, type GameRecord } from '../domain/game/game';
import type { FinishedFilter, GameRepository, StoredReview, ReviewRepository } from './ports';

/** How many games are read at a time. */
const PAGE = 100;

/**
 * Games as PGN. The tags and `[%eval]` are the ones every chess program
 * knows. The `Kopi…` tags and `[%line]` let this app take the game back as it
 * was, with its review; other programs skip them.
 */
export class ExportGames {
  constructor(private readonly games: GameRepository, private readonly reviews: ReviewRepository) {}

  async one(id: string): Promise<string> {
    const record = await this.games.find(id);
    if (!record) throw new Error(`No game ${id}`);
    return this.pgn(record);
  }

  /** Every finished game of the filter, newest first. */
  async all(filter: FinishedFilter): Promise<{ pgn: string; count: number }> {
    const texts: string[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = await this.games.finished(filter, offset, PAGE);
      for (const record of page) texts.push(await this.pgn(record));
      if (page.length < PAGE) return { pgn: texts.join('\n'), count: texts.length };
    }
  }

  private async pgn(record: GameRecord): Promise<string> {
    return toPgn(Game.restore(record), await this.reviews.find(record.id));
  }
}

export function toPgn(game: Game, review: StoredReview | undefined): string {
  const result: PgnResult = !game.outcome ? '*'
    : game.outcome.winner === null ? '1/2-1/2' : game.outcome.winner === 'w' ? '1-0' : '0-1';
  const tags = new Map<string, string>();
  if (game.imported) {
    tags.set('Event', game.imported.event || '?').set('Site', '?').set('Date', game.imported.date || '????.??.??').set('Round', '?')
      .set('White', game.imported.white || '?').set('Black', game.imported.black || '?').set('Result', result);
  } else {
    // The names the PC version uses.
    const bot = `Kopi ${game.bot![0]}${game.bot!.slice(1).toLowerCase()}`;
    tags.set('Event', 'Kopi Chess').set('Site', 'Kopi Chess').set('Date', game.startedAt.slice(0, 10).replaceAll('-', '.')).set('Round', '-')
      .set('White', game.humanColor === 'w' ? 'Player' : bot).set('Black', game.humanColor === 'b' ? 'Player' : bot).set('Result', result);
    tags.set('KopiId', game.id).set('KopiBot', game.bot!).set('KopiColor', game.humanColor)
      .set('KopiStarted', game.startedAt).set('KopiFinished', game.finishedAt ?? '');
    if (game.outcome) tags.set('KopiTermination', game.outcome.termination);
  }
  const done = review?.result;
  if (done) {
    if (done.opening) tags.set('ECO', done.opening.eco).set('Opening', done.opening.name);
    tags.set('Annotator', review.engine).set('KopiEngine', review.engine).set('KopiNodes', String(review.nodes))
      .set('KopiReviewed', done.completedAt);
  }
  const comment = (ply: number): string => (done ? verdictComment(review.verdicts[ply]!) : '');
  return formatPgn({
    tags,
    comment: comment(0),
    moves: game.moves.map(({ san }, index) => ({ san, comment: comment(index + 1) })),
    result,
  });
}

/** The verdict on the position after the move: `[%eval 0.34] [%line e2e4,e7e5]`. */
function verdictComment({ evaluation, line }: Verdict): string {
  const score = evalText(evaluation);
  return [score && `[%eval ${score}]`, line.length > 0 && `[%line ${line.join(',')}]`].filter(Boolean).join(' ');
}

/** As Lichess writes it: pawns from White's side, `#3`, `#-3`; nothing for a checkmate on the board. */
function evalText(evaluation: Evaluation): string {
  switch (evaluation.kind) {
    case 'cp':
      return (evaluation.value / 100).toFixed(2);
    case 'mate':
      return `#${evaluation.moves}`;
    case 'checkmate':
      return '';
  }
}
