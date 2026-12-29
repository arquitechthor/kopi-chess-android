import type { FinishedFilter, FinishedGame } from '../application/ports';
import { BOTS, resultOf, type BotProfile, type Result } from '../domain/game/game';
import type { Screen } from './context';
import { bar, botGlyph, el } from './dom';
import { countMoves } from './board';

const PAGE = 30;
const RESULTS: readonly Result[] = ['won', 'lost', 'drawn'];

/** Kept while the app runs, so coming back from a game finds the list as it was. */
let filter: FinishedFilter = {};

export const showHistory: Screen = ({ app, t, lang, games, go, back }) => {
  let left = false;
  let shown = 0;
  let request = 0;

  const list = el('ul', { className: 'games history' });
  const empty = el('p', { className: 'help', hidden: true });
  const more = el('button', { type: 'button', hidden: true, onclick: () => void load(false) }, t('history.more'));

  const bot = el('select', {}, el('option', { value: '' }, t('history.allBots')),
    ...BOTS.map((profile) => el('option', { value: profile, selected: profile === filter.bot }, t(`bot.${profile}`))));
  bot.setAttribute('aria-label', t('history.bot'));
  const result = el('select', {}, el('option', { value: '' }, t('history.allResults')),
    ...RESULTS.map((value) => el('option', { value, selected: value === filter.result }, t(`history.${value}`))));
  result.setAttribute('aria-label', t('history.result'));
  bot.onchange = result.onchange = () => {
    filter = { bot: (bot.value || undefined) as BotProfile | undefined, result: (result.value || undefined) as Result | undefined };
    void load(true);
  };

  app.replaceChildren(
    bar(t('history.title'), t('common.back'), back),
    el('div', { className: 'filters' }, bot, result),
    list, empty, more);

  const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  function row(game: FinishedGame): HTMLElement {
    const outcome = resultOf(game)!;
    return el('li', {}, el('button', { type: 'button', className: 'choice', onclick: () => go({ name: 'replay', id: game.id }) },
      botGlyph(game.bot),
      el('span', { className: 'option-text' },
        el('strong', {}, `${t(`bot.${game.bot}`)} · ${t(`color.${game.humanColor}`).toLowerCase()}`),
        el('small', {}, `${date.format(new Date(game.finishedAt!))} · ${t('history.length', String(countMoves(game.moves.length)))}`)),
      el('span', { className: 'result' },
        el('strong', { className: outcome }, t(`result.${outcome}`)),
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
  };
};
