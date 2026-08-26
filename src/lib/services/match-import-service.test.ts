import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import Database from "better-sqlite3";
import type { OverstatMatch, OverstatLiveData } from "@/types/overstat-api";

const dbPath = path.join(
  os.tmpdir(),
  `apex-lan-test-${process.pid}-${Date.now()}.db`,
);

function createTestDatabase() {
  const migrationSql = fs.readFileSync(
    path.join(
      process.cwd(),
      "prisma/migrations/20260716123902_init/migration.sql",
    ),
    "utf-8",
  );
  const db = new Database(dbPath);
  db.exec(migrationSql);
  db.close();
}

const mockMatch: OverstatMatch = {
  matchId: "match-1",
  playedAt: "2026-07-16T12:00:00.000Z",
  teams: [
    {
      teamId: "team-a",
      name: "Team A",
      placement: 1,
      players: [{ uid: "p1", nickname: "Alice" }],
    },
    {
      teamId: "team-b",
      name: "Team B",
      placement: 2,
      players: [{ uid: "p2", nickname: "Bob" }],
    },
  ],
  killFeed: [
    // Team A gets 2 kills in Ring 1 (t=10, t=60) and 1 kill in Ring 3 (t=250)
    {
      killerUid: "p1",
      killerName: "Alice",
      victimUid: "p2",
      victimName: "Bob",
      teamId: "team-a",
      timestamp: 10,
    },
    {
      killerUid: "p1",
      killerName: "Alice",
      victimUid: "p2",
      victimName: "Bob",
      teamId: "team-a",
      timestamp: 60,
    },
    {
      killerUid: "p1",
      killerName: "Alice",
      victimUid: "p2",
      victimName: "Bob",
      teamId: "team-a",
      timestamp: 250,
    },
    // Team B gets 1 kill in Ring 5 (t=500)
    {
      killerUid: "p2",
      killerName: "Bob",
      victimUid: "p1",
      victimName: "Alice",
      teamId: "team-b",
      timestamp: 500,
    },
  ],
};

const mockLiveData: OverstatLiveData = {
  matchId: "match-1",
  ringEvents: [
    { ring: 1, startTimestamp: 0 },
    { ring: 2, startTimestamp: 120 },
    { ring: 3, startTimestamp: 240 },
    { ring: 4, startTimestamp: 360 },
    { ring: 5, startTimestamp: 480 },
    { ring: 6, startTimestamp: 600 },
  ],
};

vi.mock("@/lib/overstat/overstat-client", () => ({
  OverstatService: { fetchMatch: vi.fn(async () => mockMatch) },
  LiveDataApiClient: { fetchLiveData: vi.fn(async () => mockLiveData) },
}));

describe("importMatch", () => {
  beforeAll(() => {
    createTestDatabase();
    process.env.DATABASE_URL = `file:${dbPath}`;
  });

  afterAll(() => {
    fs.rmSync(dbPath, { force: true });
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("resolves Rings from Live Data, scores each team, and persists everything", async () => {
    const { importMatch } = await import("./match-import-service");
    const { prisma } = await import("@/lib/prisma");

    await prisma.tournament.create({
      data: { id: "tournament-1", name: "Test Cup" },
    });

    const result = await importMatch("tournament-1", "match-1");
    expect(result.overstatMatchId).toBe("match-1");

    const teamAResult = result.results.find((r) => r.team.name === "Team A");
    const teamBResult = result.results.find((r) => r.team.name === "Team B");

    // Team A: 2 kills @Ring1 (1pt each) + 1 kill @Ring3 (2pt) = 4 kill points, placement 1 -> 12
    expect(teamAResult).toMatchObject({
      placement: 1,
      placementPoints: 12,
      killsRing12: 2,
      killsRing34: 1,
      killsRing56: 0,
      killPoints: 4,
      totalPoints: 16,
    });

    // Team B: 1 kill @Ring5 (3pt), placement 2 -> 9
    expect(teamBResult).toMatchObject({
      placement: 2,
      placementPoints: 9,
      killsRing12: 0,
      killsRing34: 0,
      killsRing56: 1,
      killPoints: 3,
      totalPoints: 12,
    });

    const killEvents = await prisma.killEvent.findMany({
      where: { matchId: result.id },
    });
    expect(killEvents).toHaveLength(4);
    expect(killEvents.find((k) => k.timestamp === 250)?.ring).toBe(3);
    expect(killEvents.find((k) => k.timestamp === 500)?.ring).toBe(5);
  });

  it("refuses to import the same Match ID twice", async () => {
    const { importMatch, MatchAlreadyImportedError } =
      await import("./match-import-service");

    await expect(importMatch("tournament-1", "match-1")).rejects.toThrow(
      MatchAlreadyImportedError,
    );
    await expect(importMatch("tournament-1", "match-1")).rejects.toThrow(
      "Матч уже импортирован.",
    );
  });
});
