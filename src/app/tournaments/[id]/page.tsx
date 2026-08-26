import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getTournamentStandings } from "@/lib/services/tournament-service";
import { ImportMatchForm } from "@/components/import-match-form";
import { StandingsTable } from "@/components/standings-table";
import { MatchHistoryList } from "@/components/match-history-list";

export const dynamic = "force-dynamic";

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const tournament = await prisma.tournament.findUnique({
    where: { id },
    include: { matches: { orderBy: { playedAt: "desc" } } },
  });

  if (!tournament) {
    notFound();
  }

  const standings = await getTournamentStandings(id);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {tournament.name}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Создан {new Date(tournament.createdAt).toLocaleDateString("ru-RU")}
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Импортировать матч
        </h2>
        <ImportMatchForm
          tournaments={[{ id: tournament.id, name: tournament.name }]}
          fixedTournamentId={tournament.id}
        />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Турнирная таблица
        </h2>
        <StandingsTable rows={standings} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">История матчей</h2>
        <MatchHistoryList
          tournamentId={tournament.id}
          matches={tournament.matches}
        />
      </section>
    </div>
  );
}
