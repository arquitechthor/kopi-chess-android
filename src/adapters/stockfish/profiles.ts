import type { BotProfile } from '../../domain/game/game';
import type { SearchRequest } from './uciEngine';

type Settings = Pick<SearchRequest, 'options' | 'go' | 'timeoutMs'>;

const COMMON = { 'Skill Level': 20, MultiPV: 1, Hash: 16 };

/**
 * ROOK and QUEEN: Stockfish holding back. Calibrated so that each bot beats
 * the one before about nine times in ten (docs/calibracion.md). A fixed
 * number of nodes, not a time, makes them equally strong on every phone.
 */
export const BOT_SETTINGS: Readonly<Record<Extract<BotProfile, 'ROOK' | 'QUEEN'>, Settings>> = {
  ROOK: { options: { ...COMMON, UCI_LimitStrength: true, UCI_Elo: 1320 }, go: 'nodes 10000', timeoutMs: 15_000 },
  QUEEN: { options: { ...COMMON, UCI_LimitStrength: true, UCI_Elo: 1800 }, go: 'nodes 20000', timeoutMs: 15_000 },
};

/**
 * The review's budget: a fixed number of nodes, so a slower phone takes
 * longer but judges the same. 500,000 is the person's choice
 * (docs/plan.md, D2). Only the first of the two lines is used, but asking
 * for one agreed less with a deep search (docs/plan.md).
 */
export const REVIEW_NODES = 500_000;
export const REVIEW_SETTINGS: Settings = {
  options: { 'Skill Level': 20, UCI_LimitStrength: false, MultiPV: 2, Hash: 64 },
  go: `nodes ${REVIEW_NODES}`,
  timeoutMs: 180_000,
};
