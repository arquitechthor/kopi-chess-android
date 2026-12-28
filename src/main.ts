import 'chessground/assets/chessground.base.css';
import 'chessground/assets/chessground.brown.css';
import 'chessground/assets/chessground.cburnett.css';
import './ui/style.css';
import { KopiBots } from './adapters/bots/kopiBots';
import { LocalGames } from './adapters/storage/localGames';
import { REVIEW_SETTINGS } from './adapters/stockfish/profiles';
import { UciEngine } from './adapters/stockfish/uciEngine';
import { workerTransport } from './adapters/stockfish/workerTransport';
import type { DeepSearch } from './application/measureSpeed';
import { PlayGames } from './application/playGames';
import type { Context, Route, Screen } from './ui/context';
import { showGame } from './ui/game';
import { showHome } from './ui/home';
import { pickLang, translator } from './ui/i18n';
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
const play = new PlayGames(
  new KopiBots(engine), new LocalGames(localStorage), () => new Date().toISOString(), () => crypto.randomUUID());

let leave: (() => void) | null = null;

function screenFor(route: Route): Screen {
  switch (route.name) {
    case 'home':
      return showHome;
    case 'game':
      return showGame(route.id);
    case 'speed':
      return showSpeed;
  }
}

const context: Context = {
  app: document.querySelector<HTMLElement>('#app')!,
  t: translator(lang),
  lang,
  play,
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

function show(route: Route): void {
  leave?.();
  leave = null;
  leave = screenFor(route)(context);
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', (event) => show((event.state as Route | null) ?? { name: 'home' }));

history.replaceState({ name: 'home' } satisfies Route, '');
show({ name: 'home' });

// Start the engine now, so the first move against BISHOP, ROOK or QUEEN does not wait for it.
engine.start().then(
  (name) => console.info(`engine ready: ${name}`),
  (error: unknown) => console.error('engine failed to start', error));
