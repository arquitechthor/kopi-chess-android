import type { PlayGames } from '../application/playGames';
import type { ExportGames } from '../application/exportGames';
import type { ImportGames } from '../application/importGames';
import type { GameRepository, TextExporter } from '../application/ports';
import type { ReviewGames } from '../application/reviewGames';
import type { DeepSearch } from '../application/measureSpeed';
import type { Lang, T } from './i18n';

export type Route = { name: 'home' } | { name: 'game'; id: string } | { name: 'history' } | { name: 'replay'; id: string } | { name: 'import' } | { name: 'speed' };

export interface Context {
  readonly app: HTMLElement;
  readonly t: T;
  readonly lang: Lang;
  readonly play: PlayGames;
  readonly games: GameRepository;
  readonly exportGames: ExportGames;
  readonly importGames: ImportGames;
  readonly exporter: TextExporter;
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
