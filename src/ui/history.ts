import type { FinishedFilter, FinishedGame } from '../application/ports';
import { BOTS, resultOf, type Result } from '../domain/game/game';
import type { Screen } from './context';
import { bar, botGlyph, el } from './dom';
import { exportPgn } from './exportDialog';
import { gameTitle } from './names';
import { countMoves } from './board';

const PAGE = 30;
const RESULTS: readonly Result[] = ['won', 'lost', 'drawn'];

/** Kept while the app runs, so coming back from a game finds the list as it was. */
let filter: FinishedFilter = {};

export const showHistory: Screen = (context) => {
  const { app, t, lang, games, go, back } = context;
  let left = false;
  let shown = 0;
  let request = 0;

  const list = el('ul', { className: 'games history' });
  const empty = el('p', { className: 'help', hidden: true });
  const more = el('button', { type: 'button', hidden: true, onclick: () => void load(false) }, t('history.more'));

  const bot = el('select', {}, el('option', { value: '' }, t('history.allBots')),
    ...BOTS.map((profile) => el('option', { value: profile, selected: profile === filter.bot }, t(`bot.${profile}`))),
    el('option', { value: 'IMPORTED', selected: filter.bot === 'IMPORTED' }, t('history.imported')));
  bot.setAttribute('aria-label', t('history.bot'));
  const result = el('select', {}, el('option', { value: '' }, t('history.allResults')),
    ...RESULTS.map((value) => el('option', { value, selected: value === filter.result }, t(`history.${value}`))));
  result.setAttribute('aria-label', t('history.result'));
  bot.onchange = result.onchange = () => {
    filter = { bot: (bot.value || undefined) as FinishedFilter['bot'], result: (result.value || undefined) as Result | undefined };
    void load(true);
  };

  const dialog = el('dialog');
  const note = el('p', { className: 'help' });
  note.setAttribute('role', 'status');
  const exportThese = el('button', { type: 'button', disabled: true }, t('history.export'));
  exportThese.onclick = async () => {
    exportThese.disabled = true;
    note.textContent = '';
    try {
      const { pgn, count } = await context.exportGames.all(filter);
      if (left) return;
      note.textContent = await exportPgn(context, dialog, t('export.many', String(count)),
        `kopi-chess-${new Date().toISOString().slice(0, 10)}.pgn`, pgn);
    } catch (error) {
      console.error('export failed', error);
      note.textContent = t('export.failed');
    }
    exportThese.disabled = shown === 0;
  };

  app.replaceChildren(
    bar(t('history.title'), t('common.back'), back),
    el('div', { className: 'filters' }, bot, result),
    el('div', { className: 'filters' },
      el('button', { type: 'button', onclick: () => go({ name: 'import' }) }, t('history.import')), exportThese),
    note, list, empty, more, dialog);

  const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function row(game: FinishedGame): HTMLElement {
    const outcome = resultOf(game);
    const title = game.bot ? `${t(`bot.${game.bot}`)} · ${t(`color.${game.humanColor}`).toLowerCase()}` : gameTitle(game, t);
    const when = game.imported ? game.imported.date.replace(/\.\?\?/g, '') || t('history.imported') : date.format(new Date(game.finishedAt!));
    return el('li', {}, el('button', { type: 'button', className: 'choice', onclick: () => go({ name: 'replay', id: game.id }) },
      botGlyph(game.bot),
      el('span', { className: 'option-text' },
        el('strong', {}, title),
        el('small', {}, `${when} · ${t('history.length', String(countMoves(game.moves.length)))}`)),
      el('span', { className: 'result' },
        outcome ? el('strong', { className: outcome }, t(`result.${outcome}`)) : el('strong', {}, score(game)),
        ...(game.accuracy === null ? [] : [el('small', {}, `${Math.round(game.accuracy)} %`)]))));
  }

  async function load(fromStart: boolean): Promise<void> {
    const asked = ++request;
    const offset = fromStart ? 0 : shown;
    try {
      const page = await games.finished(filter, offset, PAGE + 1); // one more, to know whether there is another page
      if (left || asked !== request) return;
      const rows = page.slice(0, PAGE).map(row);
      if (fromStart) list.replaceChildren(...rows);
      else list.append(...rows);
      shown = offset + rows.length;
      exportThese.disabled = shown === 0;
      more.hidden = page.length <= PAGE;
      empty.hidden = shown > 0;
      empty.textContent = t(filter.bot || filter.result ? 'history.noMatch' : 'history.empty');
    } catch (error) {
      console.error('history failed', error);
      empty.hidden = false;
      empty.textContent = t('error.storage');
    }
  }
  void load(true);

  return () => {
    left = true;
    if (dialog.open) dialog.close();
  };
};

function score({ outcome }: FinishedGame): string {
  if (!outcome) return '*';
  return outcome.winner === null ? '½–½' : outcome.winner === 'w' ? '1–0' : '0–1';
}
