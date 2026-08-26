"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { createTournamentSchema } from "@/lib/validation/tournament";
import type { z } from "zod";

type FormValues = z.infer<typeof createTournamentSchema>;

export function CreateTournamentForm() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(createTournamentSchema) });

  const mutation = useMutation({
    mutationFn: async (values: FormValues) => {
      const response = await fetch("/api/tournaments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.error ?? "Не удалось создать турнир");
      }
      return response.json();
    },
    onSuccess: () => {
      reset();
      setIsOpen(false);
      router.refresh();
    },
  });

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300"
      >
        Создать турнир
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit((values) => mutation.mutate(values))}
      className="flex flex-wrap items-start gap-2 rounded-md border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <div className="flex flex-col gap-1">
        <input
          {...register("name")}
          placeholder="Название турнира"
          className="w-64 rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          autoFocus
        />
        {errors.name && (
          <p className="text-xs text-red-600">{errors.name.message}</p>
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
        {mutation.isPending ? "Создание…" : "Сохранить"}
      </button>
      <button
        type="button"
        onClick={() => setIsOpen(false)}
        className="rounded-md px-4 py-2 text-sm text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
      >
        Отмена
      </button>
    </form>
  );
}
