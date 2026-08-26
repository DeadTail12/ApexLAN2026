import { describe, expect, it } from "vitest";
import {
  ScoringConfigError,
  aggregateKillBreakdown,
  calculateKillPoints,
  calculatePlacementPoints,
  computeTeamScore,
  pointsForRing,
} from "./scoring-service";
import { scoringRules } from "@/config/scoring-rules";
import type { ScoringRules } from "@/config/scoring-rules.schema";

describe("pointsForRing", () => {
  it("returns the configured points for each default Ring range", () => {
    expect(pointsForRing(1, scoringRules)).toBe(1);
    expect(pointsForRing(2, scoringRules)).toBe(1);
    expect(pointsForRing(3, scoringRules)).toBe(2);
    expect(pointsForRing(4, scoringRules)).toBe(2);
    expect(pointsForRing(5, scoringRules)).toBe(3);
    expect(pointsForRing(6, scoringRules)).toBe(3);
  });

  it("throws instead of guessing for an unconfigured Ring", () => {
    expect(() => pointsForRing(7, scoringRules)).toThrow(ScoringConfigError);
  });
});

describe("aggregateKillBreakdown", () => {
  it("buckets kills into the three fixed Ring ranges", () => {
    expect(aggregateKillBreakdown([1, 1, 2, 3, 4, 4, 5, 6, 6, 6])).toEqual({
      killsRing12: 3,
      killsRing34: 3,
      killsRing56: 4,
    });
  });

  it("returns all-zero counts for no kills", () => {
    expect(aggregateKillBreakdown([])).toEqual({
      killsRing12: 0,
      killsRing34: 0,
      killsRing56: 0,
    });
  });
});

describe("calculateKillPoints", () => {
  it("matches the spec formula: Ring1-2*1 + Ring3-4*2 + Ring5-6*3", () => {
    // 2 kills in Ring1-2, 1 kill in Ring3-4, 3 kills in Ring5-6
    const rings = [1, 2, 4, 5, 5, 6];
    expect(calculateKillPoints(rings, scoringRules)).toBe(
      2 * 1 + 1 * 2 + 3 * 3,
    );
  });
});

describe("calculatePlacementPoints", () => {
  it("uses the configured ALGS default table", () => {
    expect(calculatePlacementPoints(1, scoringRules)).toBe(12);
    expect(calculatePlacementPoints(20, scoringRules)).toBe(1);
  });

  it("scores 0 for a placement missing from config, without throwing", () => {
    expect(calculatePlacementPoints(999, scoringRules)).toBe(0);
  });
});

describe("computeTeamScore", () => {
  it("computes Total = Placement Points + Kill Points per the spec", () => {
    const score = computeTeamScore(1, [1, 3, 3, 5], scoringRules);
    expect(score).toEqual({
      placement: 1,
      placementPoints: 12,
      killsRing12: 1,
      killsRing34: 2,
      killsRing56: 1,
      killPoints: 1 + 2 + 2 + 3,
      totalPoints: 12 + (1 + 2 + 2 + 3),
    });
  });

  it("respects a fully custom scoring config, proving rules changes need no code changes", () => {
    const customRules: ScoringRules = {
      placement: { 1: 100 },
      killPoints: [{ from: 1, to: 6, points: 5 }],
    };
    const score = computeTeamScore(1, [1, 2, 3], customRules);
    expect(score.killPoints).toBe(15);
    expect(score.totalPoints).toBe(115);
  });
});
