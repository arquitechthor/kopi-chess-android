// Plays the bots against each other, with the app's own code and engine, to
// check that every level clearly beats the one below: npm run calibrate [games]
// The results are kept in docs/calibracion.md.

import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { KopiBots } from '../src/adapters/bots/kopiBots';
import { UciEngine } from '../src/adapters/stockfish/uciEngine';
import { Position } from '../src/domain/chess/position';
import { parseSan } from '../src/domain/chess/san';
import { toUci } from '../src/domain/chess/types';
import { BOTS, Game, type BotProfile } from '../src/domain/game/game';

const OPENINGS = [
  'e4 e5 Nf3 Nc6', 'e4 c5 Nf3 d6', 'e4 e6 d4 d5', 'e4 c6 d4 d5',
  'd4 d5 c4 e6', 'd4 Nf6 c4 g6', 'c4 e5 Nc3 Nf6', 'Nf3 d5 g3 Nf6',
];
/** A longer game counts as a draw. */
const MAX_PLIES = 300;
const games = Number(process.argv[2] ?? 100);

const engine = new UciEngine(() => {
  const child = spawn(process.execPath, [join(process.cwd(), 'node_modules/stockfish/bin/stockfish-19-lite-single.js')]);
  const lines = createInterface({ input: child.stdout });
  return {
    send: (line) => void child.stdin.write(`${line}\n`),
    onLine: (listener) => void lines.on('line', listener),
    onError: (listener) => void child.on('exit', () => listener(new Error('The engine ended'))),
    close: () => void child.kill(),
  };
});
const bots = new KopiBots(engine);

async function play(opening: string, white: BotProfile, black: BotProfile): Promise<Game> {
  let game = Game.start('calibration', 'w', white, '');
  let position = Position.initial();
  for (const san of opening.split(' ')) {
    const move = parseSan(position, san);
    position = position.apply(move);
    game = game.play(toUci(move), '');
  }
  while (!game.isOver && game.moves.length < MAX_PLIES) {
    game = game.play(await bots.chooseMove(game.position, game.position.sideToMove === 'w' ? white : black), '');
  }
  return game;
}

console.log('| Más fuerte | Más débil | Gana | Tablas | Pierde | Puntos |\n|---|---|---|---|---|---|');
for (let level = 1; level < BOTS.length; level++) {
  const stronger = BOTS[level]!;
  const weaker = BOTS[level - 1]!;
  const count = { won: 0, drawn: 0, lost: 0 };
  for (let i = 0; i < games; i++) {
    const white = i % 2 === 0; // each opening twice, once with each colour
    const { outcome } = await play(OPENINGS[Math.floor(i / 2) % OPENINGS.length]!, white ? stronger : weaker, white ? weaker : stronger);
    if (!outcome?.winner) count.drawn++;
    else if ((outcome.winner === 'w') === white) count.won++;
    else count.lost++;
  }
  const score = (count.won + count.drawn / 2) / games;
  const margin = 1.96 * Math.sqrt(score * (1 - score) / games);
  console.log(`| ${stronger} | ${weaker} | ${count.won} | ${count.drawn} | ${count.lost} | ${Math.round(100 * score)} % ± ${Math.round(100 * margin)} |`);
}
engine.close();
process.exit(0);
