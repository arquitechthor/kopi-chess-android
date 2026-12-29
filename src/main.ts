import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './ui/style.css';
import { Capacitor } from '@capacitor/core';
import { KopiBots } from './adapters/bots/kopiBots';
import { androidDatabase } from './adapters/storage/androidDatabase';
import { LocalGames } from './adapters/storage/localGames';
import { openSqliteGames } from './adapters/storage/openGames';
import { REVIEW_SETTINGS } from './adapters/stockfish/profiles';
import { UciEngine } from './adapters/stockfish/uciEngine';
import { workerTransport } from './adapters/stockfish/workerTransport';
import type { DeepSearch } from './application/measureSpeed';
import type { GameRepository } from './application/ports';
import { PlayGames } from './application/playGames';
import type { Context, Route, Screen } from './ui/context';
import { showGame } from './ui/game';
import { showHome } from './ui/home';
import { showHistory } from './ui/history';
import { pickLang, translator } from './ui/i18n';
import { showReplay } from './ui/replay';
import { showSpeed } from './ui/speed';

// The composition root: the only place that knows every adapter.

const lang = pickLang(navigator.languages);
document.documentElement.lang = lang;

const engine = new UciEngine(() => workerTransport('./engine/stockfish.js'));
const deepSearch: DeepSearch = {
  analyse: async (position) => {
    await engine.search({ fen: position.toFen(), clean: true, ...REVIEW_SETTINGS });
  },
};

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
async function openGames(): Promise<GameRepository> {
  const local = new LocalGames(localStorage);
  return Capacitor.isNativePlatform() ? openSqliteGames(androidDatabase(), local) : local;
}

async function start(): Promise<void> {
  const games = await openGames();
  context = {
    app,
    t,
    lang,
    play: new PlayGames(new KopiBots(engine), games, () => new Date().toISOString(), () => crypto.randomUUID()),
    games,
    deepSearch,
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
}

start().catch((error: unknown) => {
  console.error('storage failed', error);
  app.textContent = t('error.storage');
});

// Start the engine now, so the first move against BISHOP, ROOK or QUEEN does not wait for it.
engine.start().then(
  (name) => console.info(`engine ready: ${name}`),
  (error: unknown) => console.error('engine failed to start', error));
