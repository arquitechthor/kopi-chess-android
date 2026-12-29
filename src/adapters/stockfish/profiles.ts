import type { BotProfile } from '../../domain/game/game';
import type { SearchRequest } from './uciEngine';

type Settings = Pick<SearchRequest, 'options' | 'go' | 'timeoutMs'>;

const COMMON = { 'Skill Level': 20, MultiPV: 1, Hash: 16 };

/**
 * The same handicaps as kopi-chess on the PC (application.yml), where they
 * were calibrated. The engine here is the "lite" build, so they have to be
 * calibrated again.
 */
export const BOT_SETTINGS: Readonly<Record<Extract<BotProfile, 'BISHOP' | 'ROOK' | 'QUEEN'>, Settings>> = {
  BISHOP: { options: { ...COMMON, UCI_LimitStrength: true, UCI_Elo: 1320 }, go: 'movetime 100', timeoutMs: 15_000 },
  ROOK: { options: { ...COMMON, UCI_LimitStrength: true, UCI_Elo: 2000 }, go: 'movetime 300', timeoutMs: 15_000 },
  QUEEN: { options: { ...COMMON, UCI_LimitStrength: false }, go: 'movetime 1000', timeoutMs: 15_000 },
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
