import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { MatchAlreadyImportedError } from "@/lib/services/match-import-service";
import { OverstatApiError } from "@/lib/overstat/overstat-client";
import { RingResolutionError } from "@/lib/scoring/ring-resolver";
import { ScoringConfigError } from "@/lib/scoring/scoring-service";

/** Maps a caught error to the right HTTP status + JSON body for API routes. */
export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Некорректные данные запроса", details: error.flatten() },
      { status: 400 },
    );
  }

  if (error instanceof MatchAlreadyImportedError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  if (error instanceof OverstatApiError) {
    return NextResponse.json(
      { error: `Overstat API: ${error.message}` },
      { status: 502 },
    );
  }

  if (
    error instanceof RingResolutionError ||
    error instanceof ScoringConfigError
  ) {
    return NextResponse.json({ error: error.message }, { status: 422 });
  }

  console.error(error);
  return NextResponse.json(
    { error: "Внутренняя ошибка сервера" },
    { status: 500 },
  );
}
