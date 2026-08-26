import { scoringRulesSchema, type ScoringRules } from "./scoring-rules.schema";

/**
 * All point-scoring rules for the tournament live here, separate from the
 * business logic that applies them (see src/lib/scoring). Change the
 * numbers below to change how a match is scored — no code changes needed.
 *
 * `placement` defaults to the standard ALGS placement point table.
 * `killPoints` implements this project's custom rule: a kill is worth more
 * the later (deeper Ring) in the match it happens.
 */
export const scoringRules: ScoringRules = scoringRulesSchema.parse({
  placement: {
    1: 12,
    2: 9,
    3: 7,
    4: 5,
    5: 4,
    6: 3,
    7: 3,
    8: 2,
    9: 2,
    10: 2,
    11: 1,
    12: 1,
    13: 1,
    14: 1,
    15: 1,
    16: 1,
    17: 1,
    18: 1,
    19: 1,
    20: 1,
  },
  killPoints: [
    { from: 1, to: 2, points: 1 },
    { from: 3, to: 4, points: 2 },
    { from: 5, to: 6, points: 3 },
  ],
});
