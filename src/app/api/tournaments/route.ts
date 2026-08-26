import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createTournamentSchema } from "@/lib/validation/tournament";
import { toErrorResponse } from "@/lib/api/error-response";

export async function GET() {
  const tournaments = await prisma.tournament.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { matches: true } } },
  });

  return NextResponse.json(
    tournaments.map((t) => ({
      id: t.id,
      name: t.name,
      createdAt: t.createdAt,
      matchesPlayed: t._count.matches,
    })),
  );
}

export async function POST(request: NextRequest) {
  try {
    const body = createTournamentSchema.parse(await request.json());
    const tournament = await prisma.tournament.create({
      data: { name: body.name },
    });
    return NextResponse.json(tournament, { status: 201 });
  } catch (error) {
    return toErrorResponse(error);
  }
}
