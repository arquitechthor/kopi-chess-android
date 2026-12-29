import type { PlayGames } from '../application/playGames';
import type { GameRepository } from '../application/ports';
import type { ReviewGames } from '../application/reviewGames';
import type { DeepSearch } from '../application/measureSpeed';
import type { Lang, T } from './i18n';

export type Route = { name: 'home' } | { name: 'game'; id: string } | { name: 'history' } | { name: 'replay'; id: string } | { name: 'speed' };

export interface Context {
  readonly app: HTMLElement;
  readonly t: T;
  readonly lang: Lang;
  readonly play: PlayGames;
  readonly games: GameRepository;
  readonly review: ReviewGames;
  readonly deepSearch: DeepSearch;
  /** Ends whatever the bots' engine is searching: nobody waits for it any more. */
  stopEngine(): void;
  go(route: Route): void;
  /** Goes on to another screen without leaving this one in the history. */
  replace(route: Route): void;
  back(): void;
}

/** Draws a screen and returns what to do on leaving it. */
export type Screen = (context: Context) => () => void;
