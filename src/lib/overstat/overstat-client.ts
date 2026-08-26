import {
  overstatLiveDataSchema,
  overstatMatchSchema,
  type OverstatLiveData,
  type OverstatMatch,
} from "@/types/overstat-api";

export class OverstatApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "OverstatApiError";
  }
}

function getBaseUrl(): string {
  const baseUrl = process.env.OVERSTAT_API_BASE_URL;
  if (!baseUrl) {
    throw new OverstatApiError(
      "OVERSTAT_API_BASE_URL is not configured. Set it in .env (see .env.example).",
    );
  }
  return baseUrl.replace(/\/$/, "");
}

async function getJson(path: string): Promise<unknown> {
  const url = `${getBaseUrl()}${path}`;
  const apiKey = process.env.OVERSTAT_API_KEY;

  const response = await fetch(url, {
    headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : undefined,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new OverstatApiError(
      `Overstat API request to ${path} failed with status ${response.status}`,
      response.status,
    );
  }

  return response.json();
}

/**
 * Talks to Overstat's Match API. The user never uploads JSON manually —
 * this is the only place a Match ID turns into match data.
 */
export const OverstatService = {
  async fetchMatch(matchId: string): Promise<OverstatMatch> {
    const path = (
      process.env.OVERSTAT_MATCH_ENDPOINT ?? "/matches/{matchId}"
    ).replace("{matchId}", encodeURIComponent(matchId));
    const raw = await getJson(path);
    return overstatMatchSchema.parse(raw);
  },
};

/**
 * Talks to Overstat's Live Data API, which is the only source of truth for
 * which Ring was active at a given point in the match (see RingResolver).
 */
export const LiveDataApiClient = {
  async fetchLiveData(matchId: string): Promise<OverstatLiveData> {
    const path = (
      process.env.OVERSTAT_LIVE_DATA_ENDPOINT ?? "/matches/{matchId}/live-data"
    ).replace("{matchId}", encodeURIComponent(matchId));
    const raw = await getJson(path);
    return overstatLiveDataSchema.parse(raw);
  },
};
