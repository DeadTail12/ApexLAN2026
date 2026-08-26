import { describe, expect, it } from "vitest";
import { RingResolutionError, resolveRing } from "./ring-resolver";
import type { MatchTimeline } from "@/types/domain";

const timeline: MatchTimeline = [
  { ring: 1, startTimestamp: 0, endTimestamp: 120 },
  { ring: 2, startTimestamp: 120, endTimestamp: 240 },
  { ring: 3, startTimestamp: 240, endTimestamp: 360 },
  { ring: 4, startTimestamp: 360, endTimestamp: 480 },
  { ring: 5, startTimestamp: 480, endTimestamp: 600 },
  { ring: 6, startTimestamp: 600, endTimestamp: null },
];

describe("resolveRing", () => {
  it("resolves a timestamp comfortably inside a window", () => {
    expect(resolveRing(timeline, 60)).toBe(1);
    expect(resolveRing(timeline, 300)).toBe(3);
  });

  it("treats a kill exactly at a window's start as belonging to that (new) Ring", () => {
    expect(resolveRing(timeline, 120)).toBe(2);
    expect(resolveRing(timeline, 240)).toBe(3);
  });

  it("treats a kill one tick before a boundary as the previous Ring", () => {
    expect(resolveRing(timeline, 119)).toBe(1);
  });

  it("resolves timestamps in the final, open-ended window", () => {
    expect(resolveRing(timeline, 600)).toBe(6);
    expect(resolveRing(timeline, 999_999)).toBe(6);
  });

  it("throws instead of guessing when the timestamp precedes the first window", () => {
    expect(() => resolveRing(timeline, -1)).toThrow(RingResolutionError);
  });

  it("throws instead of guessing on an empty timeline", () => {
    expect(() => resolveRing([], 10)).toThrow(RingResolutionError);
  });

  it("throws when a gap in the timeline leaves the timestamp uncovered", () => {
    const gappyTimeline: MatchTimeline = [
      { ring: 1, startTimestamp: 0, endTimestamp: 100 },
      { ring: 3, startTimestamp: 200, endTimestamp: null },
    ];
    expect(() => resolveRing(gappyTimeline, 150)).toThrow(RingResolutionError);
  });
});
