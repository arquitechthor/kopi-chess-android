import type { Color } from '../domain/chess/types';
import type { GameRecord } from '../domain/game/game';
import type { T } from './i18n';

type Named = Pick<GameRecord, 'bot' | 'humanColor' | 'imported'>;

/** Who played each side: "You" and the bot, or the names in the PGN. */
export function playerNames({ bot, humanColor, imported }: Named, t: T): Readonly<Record<Color, string>> {
  if (imported) return { w: imported.white || t('color.w'), b: imported.black || t('color.b') };
  const you = t('review.you');
  const other = bot ? t(`bot.${bot}`) : '';
  return humanColor === 'w' ? { w: you, b: other } : { w: other, b: you };
}

export function gameTitle(game: Named, t: T): string {
  if (game.bot) return t('game.versus', t(`bot.${game.bot}`));
  const { w, b } = playerNames(game, t);
  return `${w} – ${b}`;
}
