import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getTournamentStandings } from "@/lib/services/tournament-service";
import { CreateTournamentForm } from "@/components/create-tournament-form";
import { ImportMatchForm } from "@/components/import-match-form";
import { StandingsTable } from "@/components/standings-table";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const tournaments = await prisma.tournament.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { matches: true } } },
  });

  const featured = tournaments[0];
  const featuredStandings = featured
    ? await getTournamentStandings(featured.id)
    : [];

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">Турниры</h1>
          <CreateTournamentForm />
        </div>

        {tournaments.length === 0 ? (
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Турниров пока нет — создайте первый, чтобы начать импортировать
            матчи.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tournaments.map((tournament) => (
              <li key={tournament.id}>
                <Link
                  href={`/tournaments/${tournament.id}`}
                  className="block rounded-lg border border-zinc-200 bg-white p-4 transition hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-600"
                >
                  <p className="font-medium">{tournament.name}</p>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {tournament._count.matches}{" "}
                    {tournament._count.matches === 1 ? "матч" : "матчей"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Импортировать матч
        </h2>
        <ImportMatchForm
          tournaments={tournaments.map((t) => ({ id: t.id, name: t.name }))}
        />
      </section>

      {featured && (
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold tracking-tight">
              Турнирная таблица — {featured.name}
            </h2>
            <Link
              href={`/tournaments/${featured.id}`}
              className="text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
            >
              Открыть турнир →
            </Link>
          </div>
          <StandingsTable rows={featuredStandings} />
        </section>
      )}
    </div>
  );
}
