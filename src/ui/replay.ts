import { Chessground } from 'chessground';
import type { DrawShape } from 'chessground/draw';
import type { Key } from 'chessground/types';
import type { StoredReview } from '../application/ports';
import type { Evaluation } from '../domain/analysis/evaluation';
import { CATEGORIES, reviewMoves, type Category, type MoveReview } from '../domain/analysis/review';
import { opposite } from '../domain/chess/types';
import { lineToSan } from '../domain/chess/san';
import type { Game } from '../domain/game/game';
import { cgColor, moveRows } from './board';
import type { Context, Screen } from './context';
import { ask, bar, el } from './dom';
import { exportPgn } from './exportDialog';
import { gameTitle, playerNames } from './names';
import { evalGraph, type EvalGraph } from './evalGraph';
import { localSan, outcomeLine, type Lang } from './i18n';
import { openingName } from './openingNames';

const GLYPHS: Readonly<Record<Exclude<Category, 'BOOK'>, string>> = {
  BEST: '★', GOOD: '✓', INACCURACY: '?!', MISTAKE: '?', BLUNDER: '??', MISSED_MATE: '#',
};

/** An open book, in a 24 × 24 box. Drawn, not the 📖 emoji: it takes the category's colour and looks the same on every phone. */
const BOOK_PATH = 'M11 6.4C9 4.8 5.8 4 1.5 4v14.5c4.3 0 7.5.6 9.5 2zM13 6.4c2-1.6 5.2-2.4 9.5-2.4v14.5c-4.3 0-7.5.6-9.5 2z';

/** The category's mark, to go before its name or next to a move. */
function glyph(category: Category): Node {
  if (category !== 'BOOK') return document.createTextNode(GLYPHS[category]);
  const template = document.createElement('template');
  template.innerHTML = `<svg class="book" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="${BOOK_PATH}"/></svg>`;
  return template.content;
}

/** A finished game, move by move, with its review once there is one. */
export const showReplay = (id: string): Screen => (context) => {
  const { app, t, play, review, back, replace } = context;
  let left = false;
  let destroy = (): void => undefined;

  Promise.all([play.find(id), review.find(id)]).then(([game, stored]) => {
    if (left) return;
    if (game) destroy = draw(context, game, stored);
    else replace({ name: 'home' });
  }).catch((error: unknown) => {
    console.error('replay failed', error);
    if (!left) app.replaceChildren(bar(t('history.title'), t('common.back'), back), el('p', { className: 'help' }, t('error.storage')));
  });

  return () => {
    left = true;
    destroy();
  };
};

function draw(context: Context, game: Game, found: StoredReview | undefined): () => void {
  const { app, t, lang, review, back } = context;
  const positions = game.positions();
  const last = positions.length - 1;
  let stored = found;
  let reviews: readonly MoveReview[] = [];
  let left = false;
  let ply = stored || review.status(game.id) !== 'idle' ? 0 : last;
  let graph: EvalGraph | null = null;
  /** When this screen first saw the review working, to estimate how long is left. */
  let seen: { at: number; done: number } | null = null;

  const boardElement = el('div', { className: 'board' });
  boardElement.setAttribute('aria-label', t('game.board'));
  const step = (glyph: string, label: string, target: () => number): HTMLButtonElement => {
    const button = el('button', { type: 'button', onclick: () => show(target()) }, glyph);
    button.setAttribute('aria-label', label);
    return button;
  };
  const first = step('«', t('replay.first'), () => 0);
  const previous = step('‹', t('replay.previous'), () => ply - 1);
  const next = step('›', t('replay.next'), () => ply + 1);
  const end = step('»', t('replay.last'), () => last);
  const detail = el('div', { className: 'detail', hidden: true });
  detail.setAttribute('aria-live', 'polite');
  const panel = el('section', { className: 'review' });

  const cells: HTMLElement[] = [];
  const cell = (san: string, at: number): HTMLElement => {
    if (!san) return el('span');
    const button = el('button', { type: 'button', className: 'move', onclick: () => show(at) }, localSan(san, lang), el('span', { className: 'cat' }));
    cells[at] = button;
    return button;
  };
  const moves = el('ol', { className: 'moves' }, ...moveRows(game.moves).map((row, index) => el('li', {},
    el('span', { className: 'number' }, `${row.number}.`), cell(row.white, index * 2 + 1), cell(row.black, index * 2 + 2))));
  moves.setAttribute('aria-label', t('game.moves'));

  const outcome = el('p', { className: 'status final' }, game.outcome ? outcomeLine(game, t) : '');
  const dialog = el('dialog');
  const remove = el('button', { type: 'button', className: 'quiet danger-text' }, t('replay.delete'));
  remove.onclick = async () => {
    const answer = await ask(dialog, t('replay.deleteAsk'), 'confirm', [
      el('button', { type: 'button', value: '' }, t('common.cancel')),
      el('button', { type: 'button', value: 'delete', className: 'danger' }, t('replay.delete')),
    ]);
    if (answer !== 'delete' || left) return;
    try {
      review.cancel(game.id);
      await context.games.delete(game.id);
      if (!left) back();
    } catch (error) {
      console.error('delete failed', error);
      outcome.textContent = t('error.storage');
    }
  };

  const note = el('p', { className: 'help' });
  note.setAttribute('role', 'status');
  const share = el('button', { type: 'button', className: 'wide' }, t('replay.export'));
  share.onclick = async () => {
    try {
      const pgn = await context.exportGames.one(game.id);
      if (left) return;
      const name = `kopi-chess-${(game.imported ? game.id : game.startedAt.slice(0, 16)).replace(/[^\w]+/g, '-')}.pgn`;
      note.textContent = await exportPgn(context, dialog, t('export.one'), name, pgn);
    } catch (error) {
      console.error('export failed', error);
      note.textContent = t('export.failed');
    }
  };

  app.replaceChildren(
    bar(gameTitle(game, t), t('common.back'), back),
    el('div', { className: 'board-wrap pinned' }, boardElement),
    el('div', { className: 'steps' }, first, previous, next, end),
    detail, panel, outcome, moves, share, note, remove, dialog);

  const board = Chessground(boardElement, {
    orientation: cgColor(game.humanColor),
    viewOnly: true,
    animation: { enabled: true, duration: 200 },
    drawable: {
      enabled: false,
      visible: true,
      brushes: { engine: { key: 'e', color: '#22d3ee', opacity: 0.85, lineWidth: 10 } } as never,
    },
  });

  function show(target: number): void {
    ply = Math.max(0, Math.min(last, target));
    const position = positions[ply]!;
    const move = game.moves[ply - 1]?.uci;
    board.set({
      fen: position.placement(),
      turnColor: cgColor(position.sideToMove),
      check: position.isInCheck(),
      lastMove: move ? [move.slice(0, 2) as Key, move.slice(2, 4) as Key] : undefined,
    });
    first.disabled = previous.disabled = ply === 0;
    next.disabled = end.disabled = ply === last;
    moves.querySelector('[aria-current]')?.removeAttribute('aria-current');
    const current = cells[ply];
    if (current) {
      current.setAttribute('aria-current', 'step');
      // Scrolls the list alone: scrollIntoView would also move the page.
      moves.scrollTop = current.offsetTop - moves.offsetTop - moves.clientHeight / 2;
    } else {
      moves.scrollTop = 0;
    }
    graph?.show(ply);
    showVerdict();
  }

  /** The verdict on the move that led to this position: words under the board, an arrow and a badge on it. */
  function showVerdict(): void {
    detail.hidden = !stored;
    const verdict = reviews[ply - 1];
    const played = game.moves[ply - 1];
    if (!verdict || !played) {
      board.setAutoShapes([]);
      detail.replaceChildren(el('p', { className: 'help' }, t(ply === 0 ? 'review.start' : 'review.notYet')));
      return;
    }
    const { category, best, missedMate } = verdict;
    const isBest = played.uci === best;
    const shapes: DrawShape[] = [badge(played.uci.slice(2, 4) as Key, category)];
    if (!isBest) shapes.unshift({ orig: best.slice(0, 2) as Key, dest: best.slice(2, 4) as Key, brush: 'engine' });
    board.setAutoShapes(shapes);

    const line = lineToSan(positions[ply - 1]!, stored!.verdicts[ply - 1]!.line).map((san) => localSan(san, lang));
    const number = `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}`;
    detail.replaceChildren(
      el('p', { className: 'verdict' },
        el('strong', {}, `${number} ${localSan(played.san, lang)}`),
        el('span', { className: `cat cat-${category}` }, glyph(category), ` ${t(`category.${category}`)}`),
        el('span', { className: 'evaluation' }, evaluationText(stored!.verdicts[ply]!.evaluation, lang))),
      el('p', { className: 'help' },
        missedMate !== null ? t('review.missedMate', String(missedMate), line.join(' '))
          : isBest ? t('review.engineMove')
            : t('review.best', line[0] ?? '', line.join(' '))));
  }

  function showReview(): void {
    reviews = stored ? reviewMoves(positions, game.moves, stored.verdicts, stored.result?.bookPlies ?? 0) : [];
    cells.forEach((button, at) => {
      const category = reviews[at - 1]?.category;
      const mark = button.querySelector('.cat')!;
      mark.className = category ? `cat cat-${category}` : 'cat';
      mark.replaceChildren(...(category ? [glyph(category)] : []));
      if (category) mark.setAttribute('aria-label', t(`category.${category}`));
    });
    graph = null;
    panel.replaceChildren(...panelContent());
    (graph as EvalGraph | null)?.show(ply); // panelContent() may have drawn a new one
    showVerdict();
  }

  function panelContent(): HTMLElement[] {
    if (last === 0) return [el('p', { className: 'help' }, t('review.empty'))];
    if (stored?.result) return summary(stored);
    const status = review.status(game.id);
    const start = (label: 'review.start.button' | 'game.retry'): HTMLElement =>
      el('button', { type: 'button', className: 'primary', onclick: () => review.request(game.id) }, t(label));
    if (status === 'failed') return [el('p', { className: 'help' }, t('review.failed')), start('game.retry')];
    if (status === 'idle') return [start('review.start.button')];

    const done = stored?.verdicts.length ?? 0;
    const progress = el('progress', { max: positions.length, value: done });
    if (status === 'queued') return [el('p', { className: 'help' }, t('review.queued')), progress];
    seen ??= { at: performance.now(), done };
    const steps = done - seen.done;
    const minutes = steps >= 2 ? Math.ceil((performance.now() - seen.at) / steps * (positions.length - done) / 60_000) : 0;
    const count = t('review.progress', String(Math.min(done + 1, positions.length)), String(positions.length));
    return [
      el('p', { className: 'progress-line' }, el('span', {}, count),
        ...(minutes ? [el('span', { className: 'evaluation' }, t('review.left', String(minutes)))] : [])),
      progress,
      el('p', { className: 'help' }, t('review.keepOpen'))];
  }

  function summary({ result, verdicts, engine }: StoredReview): HTMLElement[] {
    const { opening, accuracy } = result!;
    graph = evalGraph(verdicts.map(({ evaluation }) => evaluation), reviews, t('review.graph'), show);
    const percent = new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const count = (category: Category, parity: number): number =>
      reviews.filter((move, index) => index % 2 === parity && move.category === category).length;
    const sides = [game.humanColor, opposite(game.humanColor)]; // the person first
    const names = sides.map((side) => playerNames(game, t)[side]);
    const row = (header: HTMLElement | string, values: string[]): HTMLElement =>
      el('tr', {}, el('th', { scope: 'row' }, header), ...values.map((value) => el('td', {}, value)));
    const rows = [
      row(t('review.accuracy'), sides.map((side) => (accuracy[side] === null ? '–' : `${percent.format(accuracy[side]!)} %`))),
      ...CATEGORIES.map((category) => ({ category, counts: sides.map((side) => count(category, side === 'w' ? 0 : 1)) }))
        .filter(({ counts }) => counts.some((value) => value > 0))
        .map(({ category, counts }) => row(
          el('span', { className: `cat cat-${category}` }, glyph(category), ` ${t(`category.${category}`)}`), counts.map(String)))];
    return [
      graph.element,
      el('p', { className: 'help caption' }, t('review.graph')),
      el('p', {}, opening ? `${opening.eco} · ${openingName(opening.name, lang)}` : t('review.noOpening')),
      el('table', {},
        el('thead', {}, el('tr', {}, el('td'), ...names.map((name) => el('th', { scope: 'col' }, name)))),
        el('tbody', {}, ...rows)),
      el('p', { className: 'help caption' }, t('review.engine', engine))];
  }

  let refreshing = false;
  let stale = false;
  async function refresh(): Promise<void> {
    if (refreshing) {
      stale = true;
      return;
    }
    refreshing = true;
    do {
      stale = false;
      try {
        stored = await review.find(game.id);
      } catch (error) {
        console.error('review not read', error);
      }
      if (left) return;
      showReview();
    } while (stale);
    refreshing = false;
  }
  const stopListening = review.listen((gameId) => {
    if (gameId === game.id) void refresh();
  });

  show(ply);
  showReview();
  void refresh(); // whatever happened since it was read

  return () => {
    left = true;
    stopListening();
    if (dialog.open) dialog.close();
    board.destroy();
  };
}

/** The category's mark in a corner of the square the move went to. One square is 100 × 100. */
function badge(square: Key, category: Category): DrawShape {
  const mark = category === 'BOOK'
    ? `<path transform="translate(65.4 9.4) scale(1.05)" fill="currentColor" d="${BOOK_PATH}"/>`
    : `<text x="78" y="22" text-anchor="middle" dominant-baseline="central" font-size="21" font-weight="800" fill="currentColor">${GLYPHS[category]}</text>`;
  return {
    orig: square,
    customSvg: {
      html: `<g class="cat-${category}"><circle cx="78" cy="22" r="19" fill="#070a14" stroke="currentColor" stroke-width="4"/>`
        + `${mark}</g>`,
    },
  };
}

/** In pawns, from White's side: `+0.3`; a forced mate as `#3`, or `#-3` for Black. */
function evaluationText(evaluation: Evaluation, lang: Lang): string {
  switch (evaluation.kind) {
    case 'cp':
      return new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: 'exceptZero' })
        .format(evaluation.value / 100);
    case 'mate':
      return `#${evaluation.moves}`;
    case 'checkmate':
      return '#';
  }
}
