-- CreateTable
CREATE TABLE "tournaments" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "matches" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "overstatMatchId" TEXT NOT NULL,
    "tournamentId" TEXT NOT NULL,
    "playedAt" DATETIME NOT NULL,
    CONSTRAINT "matches_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "tournaments" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "teams" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tournamentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "overstatTeamId" TEXT,
    CONSTRAINT "teams_tournamentId_fkey" FOREIGN KEY ("tournamentId") REFERENCES "tournaments" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "players" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "uid" TEXT NOT NULL,
    "nickname" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    CONSTRAINT "players_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "kill_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "killerUid" TEXT NOT NULL,
    "killerName" TEXT NOT NULL,
    "victimUid" TEXT NOT NULL,
    "victimName" TEXT NOT NULL,
    "timestamp" INTEGER NOT NULL,
    "ring" INTEGER NOT NULL,
    "pointsAwarded" INTEGER NOT NULL,
    CONSTRAINT "kill_events_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "kill_events_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "match_results" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "matchId" TEXT NOT NULL,
    "teamId" TEXT NOT NULL,
    "placement" INTEGER NOT NULL,
    "placementPoints" INTEGER NOT NULL,
    "killsRing12" INTEGER NOT NULL,
    "killsRing34" INTEGER NOT NULL,
    "killsRing56" INTEGER NOT NULL,
    "killPoints" INTEGER NOT NULL,
    "totalPoints" INTEGER NOT NULL,
    CONSTRAINT "match_results_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "matches" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "match_results_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "teams" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "matches_overstatMatchId_key" ON "matches"("overstatMatchId");

-- CreateIndex
CREATE INDEX "matches_tournamentId_idx" ON "matches"("tournamentId");

-- CreateIndex
CREATE INDEX "teams_tournamentId_idx" ON "teams"("tournamentId");

-- CreateIndex
CREATE UNIQUE INDEX "teams_tournamentId_overstatTeamId_key" ON "teams"("tournamentId", "overstatTeamId");

-- CreateIndex
CREATE INDEX "players_teamId_idx" ON "players"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "players_teamId_uid_key" ON "players"("teamId", "uid");

-- CreateIndex
CREATE INDEX "kill_events_matchId_idx" ON "kill_events"("matchId");

-- CreateIndex
CREATE INDEX "kill_events_teamId_idx" ON "kill_events"("teamId");

-- CreateIndex
CREATE INDEX "match_results_matchId_idx" ON "match_results"("matchId");

-- CreateIndex
CREATE INDEX "match_results_teamId_idx" ON "match_results"("teamId");

-- CreateIndex
CREATE UNIQUE INDEX "match_results_matchId_teamId_key" ON "match_results"("matchId", "teamId");
