import type { OverstatLiveData } from "@/types/overstat-api";
import type { MatchTimeline } from "@/types/domain";
import { LiveDataApiClient } from "./overstat-client";

/**
 * Turns Overstat's raw `ringEvents` (each just "Ring N started closing at
 * timestamp T") into a sorted list of windows covering the whole match, so
 * RingResolver can binary-search a kill timestamp against it. This is the
 * only place Ring timing is derived — never guessed or hardcoded.
 */
export function buildMatchTimeline(liveData: OverstatLiveData): MatchTimeline {
  const sorted = [...liveData.ringEvents].sort(
    (a, b) => a.startTimestamp - b.startTimestamp,
  );

  return sorted.map((event, index) => {
    const next = sorted[index + 1];
    return {
      ring: event.ring,
      startTimestamp: event.startTimestamp,
      endTimestamp: next ? next.startTimestamp : null,
    };
  });
}

export const LiveDataService = {
  async getMatchTimeline(matchId: string): Promise<MatchTimeline> {
    const liveData = await LiveDataApiClient.fetchLiveData(matchId);
    return buildMatchTimeline(liveData);
  },
};
