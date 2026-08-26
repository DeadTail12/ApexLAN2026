import { notFound } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string; matchId: string }>;
}) {
  const { id: tournamentId, matchId } = await params;

  const match = await prisma.match.findFirst({
    where: { id: matchId, tournamentId },
    include: {
      tournament: true,
      results: { include: { team: true }, orderBy: { totalPoints: "desc" } },
      killEvents: { include: { team: true }, orderBy: { timestamp: "asc" } },
    },
  });

  if (!match) {
    notFound();
  }

  return (
    <div className="flex flex-col gap-8">
      <div>
        <Link
          href={`/tournaments/${tournamentId}`}
          className="text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
        >
          ← {match.tournament.name}
        </Link>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Матч {match.overstatMatchId}
        </h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          {new Date(match.playedAt).toLocaleString("ru-RU")}
        </p>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">Результаты</h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-zinc-100 text-xs tracking-wide text-zinc-500 uppercase dark:bg-zinc-900 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Team</th>
                <th className="px-4 py-3 text-right">Placement</th>
                <th className="px-4 py-3 text-right">Kills 1–2</th>
                <th className="px-4 py-3 text-right">Kills 3–4</th>
                <th className="px-4 py-3 text-right">Kills 5–6</th>
                <th className="px-4 py-3 text-right">Kill Points</th>
                <th className="px-4 py-3 text-right">Placement Points</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {match.results.map((result) => (
                <tr
                  key={result.id}
                  className="hover:bg-zinc-50 dark:hover:bg-zinc-900/50"
                >
                  <td className="px-4 py-3 font-medium">{result.team.name}</td>
                  <td className="px-4 py-3 text-right">#{result.placement}</td>
                  <td className="px-4 py-3 text-right">{result.killsRing12}</td>
                  <td className="px-4 py-3 text-right">{result.killsRing34}</td>
                  <td className="px-4 py-3 text-right">{result.killsRing56}</td>
                  <td className="px-4 py-3 text-right">{result.killPoints}</td>
                  <td className="px-4 py-3 text-right">
                    {result.placementPoints}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {result.totalPoints}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold tracking-tight">
          Лента убийств ({match.killEvents.length})
        </h2>
        <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-zinc-100 text-xs tracking-wide text-zinc-500 uppercase dark:bg-zinc-900 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Время</th>
                <th className="px-4 py-3">Убийца</th>
                <th className="px-4 py-3">Жертва</th>
                <th className="px-4 py-3">Команда</th>
                <th className="px-4 py-3 text-right">Ring</th>
                <th className="px-4 py-3 text-right">Очки</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {match.killEvents.map((kill) => (
                <tr key={kill.id}>
                  <td className="px-4 py-3 text-zinc-500 dark:text-zinc-400">
                    {kill.timestamp}s
                  </td>
                  <td className="px-4 py-3">{kill.killerName}</td>
                  <td className="px-4 py-3">{kill.victimName}</td>
                  <td className="px-4 py-3">{kill.team.name}</td>
                  <td className="px-4 py-3 text-right">{kill.ring}</td>
                  <td className="px-4 py-3 text-right">{kill.pointsAwarded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
