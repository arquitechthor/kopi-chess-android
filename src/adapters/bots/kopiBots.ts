import type { BotPlayer } from '../../application/ports';
import type { Position } from '../../domain/chess/position';
import { toUci } from '../../domain/chess/types';
import type { BotProfile } from '../../domain/game/game';
import { BOT_SETTINGS } from '../stockfish/profiles';
import type { UciEngine } from '../stockfish/uciEngine';
import { searchMove } from './searchBot';
import { pawnMove, type Random } from './pawnBot';

/**
 * How often a bot gets distracted and moves as PAWN would. It is what sets
 * the level of the ones that look ahead (docs/calibracion.md).
 */
const SLIPS = { KNIGHT: 0.5, BISHOP: 0.18 } as const;

/** The five bots: PAWN, KNIGHT and BISHOP are Kopi's own; ROOK and QUEEN are Stockfish holding back. */
export class KopiBots implements BotPlayer {
  constructor(private readonly engine: UciEngine, private readonly random: Random = Math.random) {}

  async chooseMove(position: Position, bot: BotProfile): Promise<string> {
    if (bot === 'PAWN') return toUci(pawnMove(position, this.random));
    if (bot === 'KNIGHT' || bot === 'BISHOP') {
      const slips = this.random() < SLIPS[bot];
      return toUci(slips ? pawnMove(position, this.random) : searchMove(position, this.random));
    }
    const request = { fen: position.toFen(), ...BOT_SETTINGS[bot] };
    let uci: string;
    try {
      uci = (await this.engine.search(request)).bestMove;
    } catch {
      uci = (await this.engine.search(request)).bestMove; // once more, on a fresh engine
    }
    if (!position.findMove(uci)) throw new Error(`The engine chose ${uci}, not a legal move in ${request.fen}`);
    return uci;
  }
}
