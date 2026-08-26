"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";

const formSchema = z.object({
  tournamentId: z.string().min(1, "Выберите турнир"),
  matchId: z.string().trim().min(1, "Укажите Match ID"),
});

type FormValues = z.infer<typeof formSchema>;

interface ImportMatchFormProps {
  tournaments: { id: string; name: string }[];
  /** Pre-selects a tournament and hides the picker, e.g. on a tournament's own page. */
  fixedTournamentId?: string;
}

export function ImportMatchForm({
  tournaments,
  fixedTournamentId,
}: ImportMatchFormProps) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      tournamentId: fixedTournamentId ?? tournaments[0]?.id ?? "",
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const response = await fetch(
        `/api/tournaments/${values.tournamentId}/matches`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ matchId: values.matchId }),
        },
      );
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "Не удалось импортировать матч");
      }
      return response.json();
    },
    onSuccess: () => {
      reset({
        tournamentId: fixedTournamentId ?? tournaments[0]?.id ?? "",
        matchId: "",
      });
      router.refresh();
    },
  });

  if (tournaments.length === 0) {
    return (
      <p className="text-sm text-zinc-500 dark:text-zinc-400">
        Сначала создайте турнир, чтобы импортировать в него матчи.
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="flex flex-wrap items-start gap-2 rounded-md border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      {!fixedTournamentId && (
        <div className="flex flex-col gap-1">
          <select
            {...register("tournamentId")}
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          {errors.tournamentId && (
            <p className="text-xs text-red-600">
              {errors.tournamentId.message}
            </p>
          )}
        </div>
      )}
      {fixedTournamentId && (
        <input
          type="hidden"
          {...register("tournamentId")}
          value={fixedTournamentId}
        />
      )}
      <div className="flex flex-col gap-1">
        <input
          {...register("matchId")}
          placeholder="Match ID"
          className="w-56 rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        />
        {errors.matchId && (
          <p className="text-xs text-red-600">{errors.matchId.message}</p>
        )}
        {mutation.isError && (
          <p className="text-xs text-red-600">
            {(mutation.error as Error).message}
          </p>
        )}
      </div>
      <button
        type="submit"
        disabled={mutation.isPending}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        {mutation.isPending ? "Импорт…" : "Импортировать матч"}
      </button>
    </form>
  );
}
