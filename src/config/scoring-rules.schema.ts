import { z } from "zod";

/**
 * Shape of the scoring configuration described in the spec:
 * placement points per finishing position, plus a table of Ring ranges
 * mapping to kill point values. Kept as a schema so a malformed
 * `scoring-rules.ts` fails fast instead of silently mis-scoring a match.
 */
export const killPointsRangeSchema = z
  .object({
    from: z.number().int().positive(),
    to: z.number().int().positive(),
    points: z.number().int().nonnegative(),
  })
  .refine((range) => range.from <= range.to, {
    message: "`from` must be less than or equal to `to`",
  });

export const scoringRulesSchema = z.object({
  placement: z.record(
    z.coerce.number().int().positive(),
    z.number().int().nonnegative(),
  ),
  killPoints: z.array(killPointsRangeSchema).min(1),
});

export type KillPointsRange = z.infer<typeof killPointsRangeSchema>;
export type ScoringRules = z.infer<typeof scoringRulesSchema>;
