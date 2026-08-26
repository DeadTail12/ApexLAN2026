import { z } from "zod";

export const createTournamentSchema = z.object({
  name: z.string().trim().min(1, "Название турнира обязательно"),
});

export const importMatchSchema = z.object({
  matchId: z.string().trim().min(1, "Match ID обязателен"),
});
