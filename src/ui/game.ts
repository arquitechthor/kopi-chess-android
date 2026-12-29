import { Chessground } from 'chessground';
import type { Key } from 'chessground/types';
import type { PromotionType } from '../domain/chess/types';
import type { BotProfile, Game } from '../domain/game/game';
import { cgColor, destinations, moveRows, promotions } from './board';
import type { Context, Screen } from './context';
import { ask, bar, el, TEXT_STYLE } from './dom';
import { localSan, outcomeLine } from './i18n';

/** The quick bots answer in no time: wait a little, so the person sees each move happen. */
const MIN_THINKING_MS = 450;

const PIECE_GLYPHS: Readonly<Record<PromotionType, string>> = { q: '♛', r: '♜', b: '♝', n: '♞' };

export const showGame = (id: string): Screen => (context) => {
  const { app, t, play, back, replace } = context;
  let left = false;
  let leave = (): void => undefined;
  play.find(id).then((game) => {
    if (left) return;
    if (game?.bot) leave = draw(context, game, game.bot);
    else replace({ name: 'home' });
  }, (error: unknown) => {
    console.error('game failed', error);
    if (!left) app.replaceChildren(bar(t('app.title'), t('common.back'), back), el('p', { className: 'help' }, t('error.storage')));
  });
  return () => {
    left = true;
    leave();
  };
};

function draw(context: Context, found: Game, bot: BotProfile): () => void {
  const { app, t, play, back, replace } = context;
  let game = found;
  let left = false;
  let failed = false;
  let unsaved = false;
  const botName = t(`bot.${bot}`);

  const boardElement = el('div', { className: 'board' });
  boardElement.setAttribute('aria-label', t('game.board'));
  const status = el('p', { className: 'status' });
  status.setAttribute('role', 'status');
  const moves = el('ol', { className: 'moves' });
  moves.setAttribute('aria-label', t('game.moves'));
  const resign = el('button', { type: 'button', className: 'danger' }, t('game.resign'));
  const retry = el('button', { type: 'button', className: 'primary' }, t('game.retry'));
  const again = el('button', { type: 'button' }, t('game.again'));
  const review = el('button', { type: 'button', className: 'primary' }, t('review.start.button'));
  review.onclick = () => {
    context.review.request(game.id);
    replace({ name: 'replay', id: game.id });
  };
  const dialog = el('dialog');

  app.replaceChildren(
    bar(t('game.versus', botName), t('common.back'), back),
    el('div', { className: 'board-wrap' }, boardElement),
    status,
    el('div', { className: 'actions' }, retry, review, again, resign),
    moves,
    dialog);

  const board = Chessground(boardElement, {
    orientation: cgColor(game.humanColor),
    animation: { enabled: true, duration: 200 },
    premovable: { enabled: false },
    drawable: { enabled: false },
    highlight: { lastMove: true, check: true },
    movable: { free: false, showDests: true, events: { after: (from, to) => void onHumanMove(from, to) } },
  });

  function render(): void {
    const last = game.moves[game.moves.length - 1]?.uci;
    board.set({
      fen: game.position.placement(),
      turnColor: cgColor(game.position.sideToMove),
      check: game.position.isInCheck(),
      lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : undefined,
      movable: game.isHumanTurn
        ? { color: cgColor(game.humanColor), dests: destinations(game.position) }
        : { color: undefined, dests: new Map() },
    });
    status.textContent = statusLine();
    status.classList.toggle('final', game.isOver);
    status.classList.toggle('thinking', !game.isOver && !game.isHumanTurn && !failed);
    resign.hidden = game.isOver;
    again.hidden = !game.isOver;
    review.hidden = !game.isOver || game.moves.length === 0;
    retry.hidden = !failed;
    moves.replaceChildren(...moveRows(game.moves).map((row) => el('li', {},
      el('span', { className: 'number' }, `${row.number}.`),
      el('span', {}, localSan(row.white, context.lang)),
      el('span', {}, localSan(row.black, context.lang)))));
    moves.scrollTop = moves.scrollHeight;
  }

  function statusLine(): string {
    if (unsaved) return t('error.storage');
    if (game.outcome) return outcomeLine(game, t);
    if (failed) return t('game.botFailed', botName);
    if (!game.isHumanTurn) return t('game.thinking', botName);
    return t(game.position.isInCheck() ? 'game.yourTurnCheck' : 'game.yourTurn');
  }

  async function onHumanMove(from: string, to: string): Promise<void> {
    const options = promotions(game.position, from, to);
    let uci = from + to;
    if (options.length > 0) {
      const piece = await askPromotion(options);
      if (left || game.isOver) return;
      if (!piece) {
        render(); // puts the pawn back
        return;
      }
      uci += piece;
    }
    await change(() => play.humanMove(game, uci));
    void botTurn();
  }

  /** Makes a change to the game once it is saved; if it cannot be, the game stays as it was. */
  async function change(next: () => Promise<Game>): Promise<void> {
    try {
      const changed = await next();
      if (left) return;
      game = changed;
      unsaved = false;
    } catch (error) {
      console.error('the game was not saved', error);
      if (left) return;
      unsaved = true;
    }
    render();
  }

  async function botTurn(): Promise<void> {
    if (left || game.isOver || game.isHumanTurn) return;
    failed = false;
    render();
    const asked = game;
    const isCurrent = (): boolean => !left && game === asked;
    // Let the person's own move be drawn before a bot that thinks on this thread.
    const pause = new Promise((resolve) => setTimeout(resolve, MIN_THINKING_MS));
    try {
      if (game.bot === 'PAWN' || game.bot === 'KNIGHT') await pause;
      const next = await play.botMove(asked, isCurrent);
      if (!next) return;
      await pause;
      if (!isCurrent()) return; // resigned meanwhile
      game = next;
    } catch (error) {
      if (!isCurrent()) return;
      console.error('bot move failed', error);
      failed = true;
    }
    render();
  }

  function askPromotion(options: readonly PromotionType[]): Promise<PromotionType | null> {
    return ask(dialog, t('game.promotion'), 'promotion', options.map((piece) => {
      const button = el('button', { type: 'button', className: `piece ${cgColor(game.humanColor)}`, value: piece },
        PIECE_GLYPHS[piece] + TEXT_STYLE);
      button.setAttribute('aria-label', t(`piece.${piece}`));
      return button;
    })) as Promise<PromotionType | null>;
  }

  resign.onclick = async () => {
    const answer = await ask(dialog, t('game.resignAsk'), 'confirm', [
      el('button', { type: 'button', value: '' }, t('common.cancel')),
      el('button', { type: 'button', value: 'resign', className: 'danger' }, t('game.resign')),
    ]);
    if (answer !== 'resign' || left || game.isOver) return;
    failed = false;
    context.stopEngine();
    await change(() => play.resign(game));
  };
  retry.onclick = () => void botTurn();
  again.onclick = async () => {
    try {
      const { id } = await play.start(game.humanColor === 'w' ? 'b' : 'w', bot);
      if (!left) replace({ name: 'game', id });
    } catch (error) {
      console.error('start failed', error);
      unsaved = true;
      render();
    }
  };

  render();
  void botTurn();

  return () => {
    left = true;
    context.stopEngine();
    if (dialog.open) dialog.close();
    board.destroy();
  };
}
