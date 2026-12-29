import { Chessground } from 'chessground';
import type { Key } from 'chessground/types';
import type { Game } from '../domain/game/game';
import { cgColor, moveRows } from './board';
import type { Screen } from './context';
import { ask, bar, el } from './dom';
import { localSan, outcomeLine } from './i18n';

/** A finished game, move by move. */
export const showReplay = (id: string): Screen => (context) => {
  const { app, t, play, back, replace } = context;
  let left = false;
  let destroy = (): void => undefined;

  play.find(id).then((game) => {
    if (left) return;
    if (game) destroy = draw(game);
    else replace({ name: 'home' });
  }, (error: unknown) => {
    console.error('replay failed', error);
    if (!left) app.replaceChildren(bar(t('history.title'), t('common.back'), back), el('p', { className: 'help' }, t('error.storage')));
  });

  function draw(game: Game): () => void {
    const positions = game.positions();
    let ply = positions.length - 1;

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
    const last = step('»', t('replay.last'), () => positions.length - 1);

    const cells: HTMLElement[] = [];
    const cell = (san: string, at: number): HTMLElement => {
      if (!san) return el('span');
      const button = el('button', { type: 'button', className: 'move', onclick: () => show(at) }, localSan(san, context.lang));
      cells[at] = button;
      return button;
    };
    const moves = el('ol', { className: 'moves' }, ...moveRows(game.moves).map((row, index) => el('li', {},
      el('span', { className: 'number' }, `${row.number}.`), cell(row.white, index * 2 + 1), cell(row.black, index * 2 + 2))));
    moves.setAttribute('aria-label', t('game.moves'));

    const dialog = el('dialog');
    const remove = el('button', { type: 'button', className: 'quiet danger-text' }, t('replay.delete'));
    remove.onclick = async () => {
      const answer = await ask(dialog, t('replay.deleteAsk'), 'confirm', [
        el('button', { type: 'button', value: '' }, t('common.cancel')),
        el('button', { type: 'button', value: 'delete', className: 'danger' }, t('replay.delete')),
      ]);
      if (answer !== 'delete' || left) return;
      try {
        await context.games.delete(game.id);
        if (!left) back();
      } catch (error) {
        console.error('delete failed', error);
        outcome.textContent = t('error.storage');
      }
    };
    const outcome = el('p', { className: 'status final' }, game.outcome ? outcomeLine(game, t) : '');

    app.replaceChildren(
      bar(t('game.versus', t(`bot.${game.bot}`)), t('common.back'), back),
      el('div', { className: 'board-wrap' }, boardElement),
      el('div', { className: 'steps' }, first, previous, next, last),
      outcome, moves, remove, dialog);

    const board = Chessground(boardElement, {
      orientation: cgColor(game.humanColor),
      viewOnly: true,
      animation: { enabled: true, duration: 200 },
      drawable: { enabled: false },
    });

    function show(target: number): void {
      ply = Math.max(0, Math.min(positions.length - 1, target));
      const position = positions[ply]!;
      const move = game.moves[ply - 1]?.uci;
      board.set({
        fen: position.placement(),
        turnColor: cgColor(position.sideToMove),
        check: position.isInCheck(),
        lastMove: move ? [move.slice(0, 2) as Key, move.slice(2, 4) as Key] : undefined,
      });
      first.disabled = previous.disabled = ply === 0;
      next.disabled = last.disabled = ply === positions.length - 1;
      moves.querySelector('[aria-current]')?.removeAttribute('aria-current');
      const current = cells[ply];
      if (current) {
        current.setAttribute('aria-current', 'step');
        // Scrolls the list alone: scrollIntoView would also move the page.
        moves.scrollTop = current.offsetTop - moves.offsetTop - moves.clientHeight / 2;
      } else {
        moves.scrollTop = 0;
      }
    }
    show(ply);

    return () => {
      if (dialog.open) dialog.close();
      board.destroy();
    };
  }

  return () => {
    left = true;
    destroy();
  };
};
