import type { MatchTimeline } from "@/types/domain";

export class RingResolutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RingResolutionError";
  }
}

/**
 * Determines which Ring was active at a kill's timestamp, using only the
 * match's Live Data timeline — never an assumption. A kill at `timestamp`
 * belongs to the window `[startTimestamp, endTimestamp)`; a kill exactly at
 * a Ring's start timestamp counts as that (new) Ring.
 *
 * Throws rather than guessing if the timeline doesn't cover the timestamp,
 * since silently defaulting a Ring would corrupt scoring.
 */
export function resolveRing(
  timeline: MatchTimeline,
  timestamp: number,
): number {
  if (timeline.length === 0) {
    throw new RingResolutionError(
      "Cannot resolve a Ring from an empty match timeline.",
    );
  }

  if (timestamp < timeline[0].startTimestamp) {
    throw new RingResolutionError(
      `Kill timestamp ${timestamp} is before the first recorded Ring window (starts at ${timeline[0].startTimestamp}).`,
    );
  }

  const window = timeline.find(
    (w) =>
      timestamp >= w.startTimestamp &&
      (w.endTimestamp === null || timestamp < w.endTimestamp),
  );

  if (!window) {
    throw new RingResolutionError(
      `Kill timestamp ${timestamp} does not fall within any known Ring window.`,
    );
  }

  return window.ring;
}
