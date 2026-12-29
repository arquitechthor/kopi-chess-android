import type { BotPlayer } from '../../application/ports';
import type { Position } from '../../domain/chess/position';
import { toUci } from '../../domain/chess/types';
import type { BotProfile } from '../../domain/game/game';
import { BOT_SETTINGS } from '../stockfish/profiles';
import type { UciEngine } from '../stockfish/uciEngine';
import { knightMove } from './knightBot';
import { pawnMove, type Random } from './pawnBot';

/** The five bots: PAWN and KNIGHT are Kopi's own; BISHOP, ROOK and QUEEN are Stockfish with different handicaps. */
export class KopiBots implements BotPlayer {
  constructor(private readonly engine: UciEngine, private readonly random: Random = Math.random) {}

  async chooseMove(position: Position, bot: BotProfile): Promise<string> {
    if (bot === 'PAWN') return toUci(pawnMove(position, this.random));
    if (bot === 'KNIGHT') return toUci(knightMove(position, this.random));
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
