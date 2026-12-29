import type { BotRecords } from '../application/ports';
import { BOTS, type BotProfile, type Game } from '../domain/game/game';
import type { Color } from '../domain/chess/types';
import type { Context, Screen } from './context';
import { botGlyph, el } from './dom';
import type { T } from './i18n';

const LAST_CHOICE = 'kopi-chess.last-choice.v1';

type ColorChoice = Color | 'random';

export const showHome: Screen = (context) => {
  const { app, t, play, games } = context;
  let left = false;
  Promise.all([play.inProgress(), games.records()]).then(
    ([started, records]) => {
      if (!left) draw(context, started, records);
    },
    (error: unknown) => {
      console.error('home failed', error);
      if (!left) app.replaceChildren(top(t), el('p', { className: 'help' }, t('error.storage')));
    });
  return () => {
    left = true;
  };
};

function top(t: T): HTMLElement {
  return el('header', { className: 'top' }, el('h1', {}, t('app.title')), el('p', {}, t('app.tagline')));
}

function draw({ app, t, play, go }: Context, games: readonly Game[], records: BotRecords): void {
  const last = lastChoice();
  const recordLine = (bot: BotProfile): string[] => {
    const { won, lost, drawn } = records[bot];
    return won + lost + drawn > 0 ? [t('home.record', String(won), String(lost), String(drawn))] : [];
  };

  const resume = el('section', { hidden: games.length === 0 },
    el('h2', {}, t('home.resume')),
    el('ul', { className: 'games' }, ...games.flatMap((game) => (game.bot ? [{ game, bot: game.bot }] : [])).map(({ game, bot }) => el('li', {},
      el('button', { type: 'button', className: 'choice', onclick: () => go({ name: 'game', id: game.id }) },
        botGlyph(bot),
        t('home.gameLine', t(`bot.${bot}`), t(`color.${game.humanColor}`).toLowerCase(), String(game.position.fullmoveNumber)))))));

  const bots = BOTS.map((bot) => el('label', { className: 'option' },
    el('input', { type: 'radio', name: 'bot', value: bot, checked: bot === last.bot }),
    botGlyph(bot),
    el('span', { className: 'option-text' }, el('strong', {}, t(`bot.${bot}`)), el('small', {}, t(`bot.${bot}.about`)),
      ...recordLine(bot).map((line) => el('small', { className: 'record' }, line)))));
  const colors = (['w', 'random', 'b'] as const).map((color) => el('label', {},
    el('input', { type: 'radio', name: 'color', value: color, checked: color === last.color }),
    el('span', {}, t(`color.${color}`))));

  const submit = el('button', { type: 'submit', className: 'primary' }, t('home.start'));
  const failure = el('p', { className: 'help', hidden: true }, t('error.storage'));
  const form = el('form', { className: 'new-game' },
    el('fieldset', {}, el('legend', {}, t('home.new')), el('p', { className: 'help caption ladder' }, t('home.ladder')), ...bots),
    el('fieldset', { className: 'segmented' }, el('legend', {}, t('home.color')), ...colors),
    submit, failure);
  form.onsubmit = async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const bot = data.get('bot') as BotProfile;
    const choice = data.get('color') as ColorChoice;
    remember({ bot, color: choice });
    const color: Color = choice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : choice;
    submit.disabled = true;
    try {
      go({ name: 'game', id: (await play.start(color, bot)).id });
    } catch (error) {
      console.error('start failed', error);
      submit.disabled = false;
      failure.hidden = false;
    }
  };

  app.replaceChildren(
    top(t),
    resume,
    form,
    el('button', { type: 'button', className: 'wide', onclick: () => go({ name: 'history' }) }, t('home.history')),
    el('button', { type: 'button', className: 'quiet', onclick: () => go({ name: 'speed' }) }, t('home.speed')));
}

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
