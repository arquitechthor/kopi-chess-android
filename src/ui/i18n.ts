// English and Spanish, by the phone's language.

const en = {
  'app.title': 'Kopi Chess',
  'app.tagline': 'Five bots in your phone. No account, no internet.',
  'home.resume': 'Games in progress',
  'home.gameLine': '{0} · {1} · move {2}',
  'home.new': 'New game',
  'home.color': 'Your colour',
  'home.record': 'Won {0} · Lost {1} · Drawn {2}',
  'home.start': 'Play',
  'home.speed': 'Measure this phone’s speed',
  'common.back': 'Back',
  'common.cancel': 'Cancel',
  'bot.PAWN': 'Pawn',
  'bot.KNIGHT': 'Knight',
  'bot.BISHOP': 'Bishop',
  'bot.ROOK': 'Rook',
  'bot.QUEEN': 'Queen',
  'bot.PAWN.about': 'Has just learnt the moves',
  'bot.KNIGHT.about': 'Looks one move ahead',
  'bot.BISHOP.about': 'Stockfish limited to 1320 Elo',
  'bot.ROOK.about': 'Stockfish limited to 2000 Elo',
  'bot.QUEEN.about': 'Stockfish without limits',
  'color.w': 'White',
  'color.b': 'Black',
  'color.random': 'Random',
  'game.versus': 'Against {0}',
  'game.yourTurn': 'Your move.',
  'game.yourTurnCheck': 'Your move. You are in check.',
  'game.thinking': '{0} is thinking…',
  'game.board': 'Chess board',
  'game.moves': 'Moves',
  'game.resign': 'Resign',
  'game.resignAsk': 'Resign this game?',
  'game.again': 'Play again',
  'game.retry': 'Try again',
  'game.botFailed': '{0} could not move: the engine did not answer.',
  'game.promotion': 'Promote to',
  'piece.q': 'Queen',
  'piece.r': 'Rook',
  'piece.b': 'Bishop',
  'piece.n': 'Knight',
  'outcome.win': '{0} You win.',
  'outcome.lose': '{0} You lose.',
  'outcome.draw': '{0} Draw.',
  'termination.CHECKMATE': 'Checkmate.',
  'termination.RESIGNATION': 'You resigned.',
  'termination.STALEMATE': 'Stalemate.',
  'termination.INSUFFICIENT_MATERIAL': 'Neither side can mate.',
  'termination.THREEFOLD_REPETITION': 'Threefold repetition.',
  'termination.FIFTY_MOVE_RULE': 'Fifty-move rule.',
  'speed.title': 'Engine speed',
  'speed.about': 'Searches four positions as deeply as the game review will (one million nodes each) and works out how long reviewing a whole game would take. Keep the app open meanwhile.',
  'speed.start': 'Start',
  'speed.again': 'Measure again',
  'speed.progress': 'Position {0} of {1}',
  'speed.perPosition': 'Per position',
  'speed.perGame': 'Reviewing a 40-move game',
  'speed.failed': 'The engine did not answer. Try again.',
  'unit.seconds': '{0} s',
  'unit.minutes': '{0} min',
} as const;

export type MessageKey = keyof typeof en;
export type Lang = 'en' | 'es';
export type T = (key: MessageKey, ...args: string[]) => string;

const es: Record<MessageKey, string> = {
  'app.title': 'Kopi Chess',
  'app.tagline': 'Cinco bots en tu móvil. Sin cuenta y sin internet.',
  'home.resume': 'Partidas en curso',
  'home.gameLine': '{0} · {1} · jugada {2}',
  'home.new': 'Partida nueva',
  'home.color': 'Tu color',
  'home.record': 'Ganadas {0} · Perdidas {1} · Tablas {2}',
  'home.start': 'Jugar',
  'home.speed': 'Medir la velocidad de este móvil',
  'common.back': 'Volver',
  'common.cancel': 'Cancelar',
  'bot.PAWN': 'Peón',
  'bot.KNIGHT': 'Caballo',
  'bot.BISHOP': 'Alfil',
  'bot.ROOK': 'Torre',
  'bot.QUEEN': 'Dama',
  'bot.PAWN.about': 'Acaba de aprender a mover',
  'bot.KNIGHT.about': 'Mira una jugada por delante',
  'bot.BISHOP.about': 'Stockfish limitado a 1320 de Elo',
  'bot.ROOK.about': 'Stockfish limitado a 2000 de Elo',
  'bot.QUEEN.about': 'Stockfish sin límites',
  'color.w': 'Blancas',
  'color.b': 'Negras',
  'color.random': 'Al azar',
  'game.versus': 'Contra {0}',
  'game.yourTurn': 'Te toca.',
  'game.yourTurnCheck': 'Te toca. Estás en jaque.',
  'game.thinking': '{0} está pensando…',
  'game.board': 'Tablero de ajedrez',
  'game.moves': 'Jugadas',
  'game.resign': 'Abandonar',
  'game.resignAsk': '¿Abandonar esta partida?',
  'game.again': 'Jugar otra',
  'game.retry': 'Volver a probar',
  'game.botFailed': '{0} no ha podido mover: el motor no responde.',
  'game.promotion': 'Coronar',
  'piece.q': 'Dama',
  'piece.r': 'Torre',
  'piece.b': 'Alfil',
  'piece.n': 'Caballo',
  'outcome.win': '{0} Has ganado.',
  'outcome.lose': '{0} Has perdido.',
  'outcome.draw': '{0} Tablas.',
  'termination.CHECKMATE': 'Jaque mate.',
  'termination.RESIGNATION': 'Has abandonado.',
  'termination.STALEMATE': 'Rey ahogado.',
  'termination.INSUFFICIENT_MATERIAL': 'Nadie puede dar mate.',
  'termination.THREEFOLD_REPETITION': 'Triple repetición.',
  'termination.FIFTY_MOVE_RULE': 'Regla de los cincuenta movimientos.',
  'speed.title': 'Velocidad del motor',
  'speed.about': 'Busca en cuatro posiciones con la misma profundidad que tendrá el repaso (un millón de nodos cada una) y calcula cuánto tardaría en repasar una partida entera. Mantén la app abierta mientras tanto.',
  'speed.start': 'Empezar',
  'speed.again': 'Volver a medir',
  'speed.progress': 'Posición {0} de {1}',
  'speed.perPosition': 'Por posición',
  'speed.perGame': 'Repasar una partida de 40 jugadas',
  'speed.failed': 'El motor no responde. Vuelve a probar.',
  'unit.seconds': '{0} s',
  'unit.minutes': '{0} min',
};

export const MESSAGES: Readonly<Record<Lang, Record<MessageKey, string>>> = { en, es };

export function pickLang(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (base === 'es' || base === 'en') return base;
  }
  return 'en';
}

export function translator(lang: Lang): T {
  return (key, ...args) => MESSAGES[lang][key].replace(/\{(\d)\}/g, (_, index: string) => args[Number(index)] ?? '');
}

const SPANISH_LETTERS: Readonly<Record<string, string>> = { N: 'C', B: 'A', R: 'T', Q: 'D', K: 'R' };

/** SAN with the language's piece letters: `Nf3` is `Cf3` in Spanish. */
export function localSan(san: string, lang: Lang): string {
  return lang === 'es' && !san.startsWith('O') ? san.replace(/[NBRQK]/g, (letter) => SPANISH_LETTERS[letter]!) : san;
}
