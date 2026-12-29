import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './ui/style.css';
import { Capacitor } from '@capacitor/core';
import { KopiBots } from './adapters/bots/kopiBots';
import { androidDatabase } from './adapters/storage/androidDatabase';
import { LocalGames } from './adapters/storage/localGames';
import { LocalReviews } from './adapters/storage/localReviews';
import { openSqliteGames } from './adapters/storage/openGames';
import { SqliteReviews } from './adapters/storage/sqliteReviews';
import { readIndex } from './adapters/openings/openingBook';
import { androidExporter, browserExporter } from './adapters/textExporter';
import { keepScreenOn } from './adapters/screen';
import { StockfishReview } from './adapters/stockfish/stockfishReview';
import { UciEngine, type UciTransport } from './adapters/stockfish/uciEngine';
import { workerTransport } from './adapters/stockfish/workerTransport';
import type { GameRepository, OpeningBook, ReviewRepository } from './application/ports';
import { ExportGames } from './application/exportGames';
import { ImportGames } from './application/importGames';
import { PlayGames } from './application/playGames';
import { ReviewGames } from './application/reviewGames';
import type { Context, Route, Screen } from './ui/context';
import { showGame } from './ui/game';
import { showHome } from './ui/home';
import { showHistory } from './ui/history';
import { pickLang, translator } from './ui/i18n';
import { showImport } from './ui/import';
import { showReplay } from './ui/replay';
import { showSpeed } from './ui/speed';

// The composition root: the only place that knows every adapter.

const lang = pickLang(navigator.languages);
document.documentElement.lang = lang;

const openWorker = (): UciTransport => workerTransport('./engine/stockfish.js');
const engine = new UciEngine(openWorker);
/** Reviews have an engine of their own, so a bot never waits behind them. */
const reviewEngine = (): StockfishReview => new StockfishReview(new UciEngine(openWorker));

const app = document.querySelector<HTMLElement>('#app')!;
const t = translator(lang);
let context: Context;
let leave: (() => void) | null = null;

function screenFor(route: Route): Screen {
  switch (route.name) {
    case 'home':
      return showHome;
    case 'game':
      return showGame(route.id);
    case 'history':
      return showHistory;
    case 'replay':
      return showReplay(route.id);
    case 'import':
      return showImport;
    case 'speed':
      return showSpeed;
  }
}

function show(route: Route): void {
  leave?.();
  leave = null;
  leave = screenFor(route)(context);
  window.scrollTo(0, 0);
}

/** SQLite in the app; the browser's storage under `npm run dev`. */
async function openStorage(): Promise<{ games: GameRepository; reviews: ReviewRepository }> {
  const local = new LocalGames(localStorage);
  if (!Capacitor.isNativePlatform()) return { games: local, reviews: new LocalReviews(localStorage) };
  const database = androidDatabase();
  return { games: await openSqliteGames(database, local), reviews: new SqliteReviews(database) };
}

async function loadBook(): Promise<OpeningBook> {
  const response = await fetch('./openings.tsv');
  if (!response.ok) throw new Error(`No opening book: ${response.status}`);
  return readIndex(await response.text());
}

async function start(): Promise<void> {
  const { games, reviews } = await openStorage();
  const now = (): string => new Date().toISOString();
  const review = new ReviewGames(games, reviews, reviewEngine(), loadBook, now,
    (working) => {
      if (Capacitor.isNativePlatform()) keepScreenOn(working);
    });
  context = {
    app,
    t,
    lang,
    play: new PlayGames(new KopiBots(engine), games, now, () => crypto.randomUUID()),
    games,
    exportGames: new ExportGames(games, reviews),
    importGames: new ImportGames(games, reviews, loadBook, now),
    exporter: Capacitor.isNativePlatform() ? androidExporter() : browserExporter(),
    review,
    deepSearch: reviewEngine(),
    stopEngine: () => engine.stop(),
    // Each screen is a history entry, so Android's back button walks back.
    go(route) {
      history.pushState(route, '');
      show(route);
    },
    replace(route) {
      history.replaceState(route, '');
      show(route);
    },
    back: () => history.back(),
  };

  window.addEventListener('popstate', (event) => show((event.state as Route | null) ?? { name: 'home' }));
  history.replaceState({ name: 'home' } satisfies Route, '');
  show({ name: 'home' });
  console.info(`storage ready: ${(await games.inProgress()).length} in progress`);
  await review.resume();
}

start().catch((error: unknown) => {
  console.error('storage failed', error);
  app.textContent = t('error.storage');
});

// Start the engine now, so the first move against BISHOP, ROOK or QUEEN does not wait for it.
engine.start().then(
  (name) => console.info(`engine ready: ${name}`),
  (error: unknown) => console.error('engine failed to start', error));
