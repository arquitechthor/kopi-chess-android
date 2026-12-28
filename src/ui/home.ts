import { BOTS, type BotProfile } from '../domain/game/game';
import type { Color } from '../domain/chess/types';
import type { Screen } from './context';
import { el } from './dom';

const GLYPHS: Readonly<Record<BotProfile, string>> = { PAWN: '♟', KNIGHT: '♞', BISHOP: '♝', ROOK: '♜', QUEEN: '♛' };
const TEXT_STYLE = '\uFE0E'; // the plain glyph, never the emoji
const LAST_CHOICE = 'kopi-chess.last-choice.v1';

type ColorChoice = Color | 'random';

export const showHome: Screen = ({ app, t, play, go }) => {
  const last = lastChoice();
  const games = play.inProgress();
  const records = play.records();
  const recordLine = (bot: BotProfile): string[] => {
    const { won, lost, drawn } = records[bot];
    return won + lost + drawn > 0 ? [t('home.record', String(won), String(lost), String(drawn))] : [];
  };

  const resume = el('section', { hidden: games.length === 0 },
    el('h2', {}, t('home.resume')),
    el('ul', { className: 'games' }, ...games.map((game) => el('li', {},
      el('button', { type: 'button', className: 'choice', onclick: () => go({ name: 'game', id: game.id }) },
        el('span', { className: 'glyph', ariaHidden: 'true' }, GLYPHS[game.bot] + TEXT_STYLE),
        t('home.gameLine', t(`bot.${game.bot}`), t(`color.${game.humanColor}`).toLowerCase(), String(game.position.fullmoveNumber)))))));

  const bots = BOTS.map((bot) => el('label', { className: 'option' },
    el('input', { type: 'radio', name: 'bot', value: bot, checked: bot === last.bot }),
    el('span', { className: 'glyph', ariaHidden: 'true' }, GLYPHS[bot] + TEXT_STYLE),
    el('span', { className: 'option-text' }, el('strong', {}, t(`bot.${bot}`)), el('small', {}, t(`bot.${bot}.about`)),
      ...recordLine(bot).map((line) => el('small', { className: 'record' }, line)))));
  const colors = (['w', 'random', 'b'] as const).map((color) => el('label', {},
    el('input', { type: 'radio', name: 'color', value: color, checked: color === last.color }),
    el('span', {}, t(`color.${color}`))));

  const form = el('form', { className: 'new-game' },
    el('fieldset', {}, el('legend', {}, t('home.new')), ...bots),
    el('fieldset', { className: 'segmented' }, el('legend', {}, t('home.color')), ...colors),
    el('button', { type: 'submit', className: 'primary' }, t('home.start')));
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const bot = data.get('bot') as BotProfile;
    const choice = data.get('color') as ColorChoice;
    remember({ bot, color: choice });
    const color: Color = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    go({ name: 'game', id: play.start(color, bot).id });
  };

  app.replaceChildren(
    el('header', { className: 'top' }, el('h1', {}, t('app.title')), el('p', {}, t('app.tagline'))),
    resume,
    form,
    el('button', { type: 'button', className: 'quiet', onclick: () => go({ name: 'speed' }) }, t('home.speed')));
  return () => undefined;
};

function lastChoice(): { bot: BotProfile; color: ColorChoice } {
  try {
    const { bot, color } = JSON.parse(localStorage.getItem(LAST_CHOICE) ?? '{}') as { bot?: BotProfile; color?: ColorChoice };
    return {
      bot: bot && BOTS.includes(bot) ? bot : 'PAWN',
      color: color === 'b' || color === 'random' ? color : 'w',
    };
  } catch {
    return { bot: 'PAWN', color: 'w' };
  }
}

function remember(choice: { bot: BotProfile; color: ColorChoice }): void {
  try {
    localStorage.setItem(LAST_CHOICE, JSON.stringify(choice));
  } catch {
    // only a convenience
  }
}
