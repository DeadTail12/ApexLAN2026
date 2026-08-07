import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  SCORING_RULES,
  aggregateKillBreakdown,
  computeTeamScore,
  pointsForRing,
  sortScoreRows,
} from "../src/scoring.js";
import { parseMatchTelemetry, scoreTelemetryMatch } from "../src/telemetry.js";
import { TournamentStore } from "../src/store.js";

function player(name, teamId, teamName, nucleusHash) {
  return { name, teamId, teamName, nucleusHash };
}

const alice = player("Alice", 1, "Team A", "a");
const bob = player("Bob", 2, "Team B", "b");

function minimalTelemetry() {
  return [
    { category: "matchSetup", timestamp: 0, serverId: "match-1" },
    { category: "gameStateChanged", timestamp: 0, state: "Playing" },
    { category: "ringStartClosing", timestamp: 100 },
    {
      category: "playerKilled",
      timestamp: 50,
      attacker: alice,
      victim: bob,
      awardedTo: alice,
    },
    { category: "squadEliminated", timestamp: 90, players: [bob] },
    {
      category: "matchStateEnd",
      timestamp: 120,
      state: "WinnerDetermined",
      winners: [alice],
    },
  ];
}

test("scoring table is copied exactly", () => {
  assert.equal(SCORING_RULES.placement[1], 24);
  assert.equal(SCORING_RULES.placement[2], 18);
  assert.equal(SCORING_RULES.placement[7], 6);
  assert.equal(SCORING_RULES.placement[15], 2);
  assert.equal(SCORING_RULES.placement[20], 0);
  assert.equal(pointsForRing(1), 1);
  assert.equal(pointsForRing(20), 1);
});

test("kills are bucketed and total is placement plus kills", () => {
  assert.deepEqual(aggregateKillBreakdown([1, 2, 3, 4, 5, 7]), {
    killsRing12: 2,
    killsRing34: 2,
    killsRing56: 2,
  });
  assert.deepEqual(computeTeamScore(1, [1, 3, 5, 7]), {
    placement: 1,
    placementPoints: 24,
    killsRing12: 1,
    killsRing34: 1,
    killsRing56: 2,
    killPoints: 4,
    totalPoints: 28,
  });
});

test("parser supports the telemetry envelope and resolves Ring windows", () => {
  const wrapped = minimalTelemetry().map((data) => ({ type: "Event", data }));
  const { normalizedMatch, timeline } = parseMatchTelemetry(wrapped);
  assert.equal(normalizedMatch.sourceMatchId, "match-1");
  assert.deepEqual(timeline, [
    { ring: 1, startTimestamp: 0, endTimestamp: 100 },
    { ring: 2, startTimestamp: 100, endTimestamp: null },
  ]);
});

test("score ranking uses total, kills, then placement", () => {
  const rows = sortScoreRows([
    { teamName: "Athens", totalPoints: 15, killPoints: 1, placement: 3 },
    { teamName: "Zenless", totalPoints: 15, killPoints: 5, placement: 4 },
  ]);
  assert.equal(rows[0].teamName, "Zenless");
});

test("custom scoring rules are applied during import", () => {
  const match = scoreTelemetryMatch(minimalTelemetry(), {
    placement: { 1: 10, 2: 5 },
    killPoints: [{ from: 1, to: 999, points: 3 }],
  });
  const winner = match.teams.find(({ teamName }) => teamName === "Team A");
  assert.deepEqual(
    {
      killPoints: winner.killPoints,
      placementPoints: winner.placementPoints,
      totalPoints: winner.totalPoints,
    },
    { killPoints: 3, placementPoints: 10, totalPoints: 13 },
  );
});

test("player statistics include enemy damage and reported counters", () => {
  const events = minimalTelemetry();
  events.splice(
    events.length - 1,
    0,
    {
      category: "playerDamaged",
      timestamp: 70,
      attacker: alice,
      victim: bob,
      damageInflicted: 57,
    },
    {
      category: "playerDamaged",
      timestamp: 71,
      attacker: alice,
      victim: alice,
      damageInflicted: 10,
    },
    {
      category: "playerStatChanged",
      timestamp: 72,
      player: alice,
      statName: "kills",
      newValue: 1,
    },
    {
      category: "playerStatChanged",
      timestamp: 73,
      player: alice,
      statName: "assists",
      newValue: 2,
    },
    {
      category: "playerStatChanged",
      timestamp: 74,
      player: alice,
      statName: "knockdowns",
      newValue: 3,
    },
  );

  const match = scoreTelemetryMatch(events);
  const stats = match.playerStats.find(({ playerName }) => playerName === "Alice");
  assert.deepEqual(
    {
      damage: stats.damage,
      kills: stats.kills,
      assists: stats.assists,
      knockdowns: stats.knockdowns,
    },
    { damage: 57, kills: 1, assists: 2, knockdowns: 3 },
  );
});

test("changing scoring rules recalculates already imported matches", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "apex-scoring-"));
  try {
    const store = new TournamentStore(path.join(directory, "state.json"));
    await store.load();
    await store.importMatch(minimalTelemetry(), "test.json");
    await store.setScoringRules({
      killPoints: 4,
      placement: Object.fromEntries(
        Array.from({ length: 20 }, (_, index) => [index + 1, index === 0 ? 30 : 0]),
      ),
    });

    const winner = store.publicState().matches[0].rows[0];
    assert.equal(winner.killPoints, 4);
    assert.equal(winner.placementPoints, 30);
    assert.equal(winner.totalPoints, 34);
    const player = store.publicState().playerStats.find(
      ({ playerName }) => playerName === "Alice",
    );
    assert.equal(player.kills, 1);
    assert.equal("uid" in player, false);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("custom scoring requires values for every placement", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "apex-scoring-"));
  try {
    const store = new TournamentStore(path.join(directory, "state.json"));
    await store.load();
    await assert.rejects(
      store.setScoringRules({ killPoints: 2, placement: { 1: 20 } }),
      /Укажите очки за 2 место/,
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("provided real telemetry produces the reference result", async () => {
  const input = JSON.parse(
    await readFile(
      new URL(
        "../docs/2026_07_19_4_1011116_11321646_df5a8ae8_a66a_45d8_91c5_4282a1139b4a.json",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  const match = scoreTelemetryMatch(input);
  const rows = sortScoreRows(match.teams);

  assert.equal(
    match.sourceMatchId,
    "4:1011116:11321646:df5a8ae8-a66a-45d8-91c5-4282a1139b4a",
  );
  assert.equal(match.teams.length, 13);
  assert.deepEqual(
    rows.slice(0, 5).map(({ teamName, totalPoints }) => [teamName, totalPoints]),
    [
      ["Arabskiy Flip", 39],
      ["TopovyePodrostki", 26],
      ["Zenless Zone Zero", 15],
      ["Athens", 15],
      ["17607", 14],
    ],
  );
  assert.deepEqual(
    [...match.playerStats]
      .sort((a, b) => b.damage - a.damage)
      .slice(0, 3)
      .map(({ playerName, damage, kills, assists, knockdowns }) => [
        playerName,
        damage,
        kills,
        assists,
        knockdowns,
      ]),
    [
      ["Starklitor", 1759, 5, 5, 5],
      ["альт герллл", 1664, 4, 4, 4],
      ["eguridze", 1614, 4, 5, 4],
    ],
  );
});
