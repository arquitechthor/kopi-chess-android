import { gameAccuracy } from '../domain/analysis/accuracy';
import type { Evaluation } from '../domain/analysis/evaluation';
import type { Verdict } from '../domain/analysis/review';
import { parsePgn, type PgnGame } from '../domain/chess/pgn';
import { Position } from '../domain/chess/position';
import { parseSan } from '../domain/chess/san';
import { opposite, toUci } from '../domain/chess/types';
import { BOTS, Game, type BotProfile } from '../domain/game/game';
import type { GameRepository, OpeningBook, ReviewRepository, StoredReview } from './ports';
import { openingOf } from './reviewGames';

export type ImportProblem = 'NO_MOVES' | 'OTHER_START' | 'BAD_MOVE' | 'STORAGE';

export interface ImportFailure {
  /** Which game of the text, from 1. */
  readonly number: number;
  readonly problem: ImportProblem;
  /** For a `BAD_MOVE`: `12. Qxz9`, `12... Qxz9`. */
  readonly move: string;
}

export interface ImportReport {
  /** The ids of the new games, in the order of the text. */
  readonly added: readonly string[];
  /** Already here, and nothing new in the text. */
  readonly known: readonly string[];
  /** Already here, but not their review: now it is. */
  readonly reviewed: readonly string[];
  readonly failures: readonly ImportFailure[];
}

class Refused extends Error {
  constructor(readonly problem: ImportProblem, readonly move = '') {
    super(problem);
  }
}

/** Games from PGN: this app's own, back as they were with their review, and anyone else's. */
export class ImportGames {
  constructor(
    private readonly games: GameRepository,
    private readonly reviews: ReviewRepository,
    private readonly loadBook: () => Promise<OpeningBook>,
    private readonly now: () => string,
  ) {}

  /** What a text holds, before importing it. `own` are games against this app's bots. */
  read(text: string): { games: readonly PgnGame[]; own: number } {
    const games = parsePgn(text);
    return { games, own: games.filter(isOwn).length };
  }

  /**
   * @param mine whether the games against the bots are the person's: then they
   *             count in the records. Otherwise they come in like any other.
   */
  async run(games: readonly PgnGame[], mine: boolean, onProgress: (done: number) => void): Promise<ImportReport> {
    const report = { added: [] as string[], known: [] as string[], reviewed: [] as string[], failures: [] as ImportFailure[] };
    let book: OpeningBook | null = null;
    for (const [index, pgn] of games.entries()) {
      onProgress(index);
      await new Promise((resolve) => setTimeout(resolve)); // lets the progress be drawn
      try {
        const game = this.game(pgn, mine);
        const review = readReview(pgn, game);
        const here = await this.games.find(game.id);
        if (!here) await this.games.save(game.toRecord());
        const add = review !== null && !(await this.reviews.find(game.id))?.result;
        if (add) {
          book ??= await this.loadBook();
          await this.reviews.put(game.id, {
            ...review,
            result: {
              completedAt: isoOr(pgn.tags.get('KopiReviewed'), this.now()),
              ...openingOf(game.positions(), book),
              accuracy: gameAccuracy(review.verdicts.map(({ evaluation }) => evaluation)),
            },
          });
        }
        (here ? (add ? report.reviewed : report.known) : report.added).push(game.id);
      } catch (error) {
        if (!(error instanceof Refused)) console.error('import failed', error);
        report.failures.push({
          number: index + 1,
          problem: error instanceof Refused ? error.problem : 'STORAGE',
          move: error instanceof Refused ? error.move : '',
        });
      }
    }
    onProgress(games.length);
    return report;
  }

  private game(pgn: PgnGame, mine: boolean): Game {
    const fen = pgn.tags.get('FEN');
    if (fen && fen.split(' ').slice(0, 4).join(' ') !== Position.initial().toFen().split(' ').slice(0, 4).join(' ')) {
      throw new Refused('OTHER_START');
    }
    const moves = readMoves(pgn);
    const own = mine ? this.ownGame(pgn, moves) : null;
    if (own) return own;
    if (moves.length === 0) throw new Refused('NO_MOVES');
    const tag = (name: string): string => {
      const value = pgn.tags.get(name)?.trim() ?? '';
      return /^[?.\s-]*$/.test(value) ? '' : value.slice(0, 200);
    };
    const imported = { white: tag('White'), black: tag('Black'), date: tag('Date'), event: tag('Event'), result: pgn.result };
    const id = `pgn-${hash([imported.white, imported.black, imported.date, ...moves].join('|'))}`;
    return Game.fromPgn(id, imported, moves, this.now());
  }

  /** One of this app's games as it was, or null if its tags do not add up. */
  private ownGame({ tags }: PgnGame, moves: readonly string[]): Game | null {
    const id = tags.get('KopiId')!;
    const color = tags.get('KopiColor');
    if (!isOwn({ tags }) || !/^[\w-]{8,64}$/.test(id) || (color !== 'w' && color !== 'b')) return null;
    const started = isoOr(tags.get('KopiStarted'), this.now());
    const finished = isoOr(tags.get('KopiFinished'), started);
    try {
      let game = Game.start(id, color, tags.get('KopiBot') as BotProfile, started);
      for (const uci of moves) game = game.play(uci, finished);
      if (!game.isOver && tags.get('KopiTermination') === 'RESIGNATION') game = game.resign(finished);
      return game.isOver ? game : null;
    } catch {
      return null;
    }
  }
}

const isOwn = ({ tags }: Pick<PgnGame, 'tags'>): boolean =>
  tags.has('KopiId') && (BOTS as readonly string[]).includes(tags.get('KopiBot') ?? '');

function readMoves(pgn: PgnGame): string[] {
  let position = Position.initial();
  return pgn.moves.map(({ san }, index) => {
    try {
      const move = parseSan(position, san);
      position = position.apply(move);
      return toUci(move);
    } catch {
      throw new Refused('BAD_MOVE', `${Math.floor(index / 2) + 1}${index % 2 ? '...' : '.'} ${san.slice(0, 20)}`);
    }
  });
}

/** The review this app wrote, only if it is whole: one verdict per position, each with a legal move. */
function readReview(pgn: PgnGame, game: Game): Omit<StoredReview, 'result'> | null {
  const engine = pgn.tags.get('KopiEngine');
  const nodes = Number(pgn.tags.get('KopiNodes'));
  if (!engine || !Number.isInteger(nodes) || nodes <= 0 || game.moves.length === 0) return null;
  const comments = [pgn.comment, ...pgn.moves.map(({ comment }) => comment)];
  const verdicts: Verdict[] = [];
  for (const [ply, position] of game.positions().entries()) {
    const comment = comments[ply] ?? '';
    const evaluation = readEval(comment);
    const line = /\[%line ([a-h1-8qrbn,]+)\]/.exec(comment.replace(/, /g, ','))?.[1]?.split(',') ?? [];
    if (!position.hasLegalMove()) {
      verdicts.push({
        evaluation: position.isInCheck() ? { kind: 'checkmate', winner: opposite(position.sideToMove) } : { kind: 'cp', value: 0 },
        line: [],
      });
    } else if (evaluation && line[0] && position.findMove(line[0])) {
      verdicts.push({ evaluation, line });
    } else {
      return null;
    }
  }
  return { engine: engine.slice(0, 100), nodes, verdicts };
}

function readEval(comment: string): Evaluation | null {
  const [, mate, pawns] = /\[%eval (?:#(-?\d+)|(-?\d+(?:\.\d+)?))/.exec(comment) ?? [];
  if (mate !== undefined && Number(mate) !== 0) return { kind: 'mate', moves: Number(mate) };
  if (pawns !== undefined) return { kind: 'cp', value: Math.round(Number(pawns) * 100) || 0 };
  return null;
}

function isoOr(text: string | undefined, fallback: string): string {
  return text && /^\d{4}-\d\d-\d\dT[\d:.]+Z$/.test(text) && !Number.isNaN(Date.parse(text)) ? text : fallback;
}

/** The same game always gets the same id, so importing it twice does not repeat it. Two FNV-1a, 64 bits in all. */
function hash(text: string): string {
  return [0x811c9dc5, 0x9747b28c].map((seed) => {
    let value = seed;
    for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
    return (value >>> 0).toString(16).padStart(8, '0');
  }).join('');
}
