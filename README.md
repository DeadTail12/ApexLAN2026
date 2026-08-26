# Apex LAN — турнирная система с зональным начислением очков

Веб-приложение для проведения турниров Apex Legends с собственной системой
начисления очков: стоимость килла зависит от того, в какой зоне (Ring) он
был совершён, а не фиксирована как в стандартной системе ALGS. Матчи
импортируются по Match ID через Overstat API — вручную грузить JSON не нужно.

## Быстрый старт

```bash
npm install
npm run dev
```

Откройте `http://localhost:3000`. `npm install` автоматически сгенерирует
Prisma Client (`postinstall`), а `npm run dev` применит миграции к локальной
SQLite-базе `dev.db` (`predev`) перед запуском сервера.

Скопируйте `.env.example` в `.env` и заполните переменные `OVERSTAT_*`
реальными значениями Overstat API, прежде чем импортировать матчи (см.
раздел [Overstat API](#overstat-api-важное-допущение) ниже).

## Что можно делать

- Создать турнир.
- Импортировать матч по Match ID (данные подтягиваются из Overstat API
  автоматически, включая Live Data для определения зоны каждого килла).
- Посмотреть общую турнирную таблицу (сумма очков по всем матчам турнира).
- Посмотреть детальную статистику отдельного матча, включая ленту убийств
  с указанием Ring и начисленных очков за каждый килл.
- Повторно открыть проект без потери данных — всё хранится в SQLite/Postgres
  через Prisma.
- Попытка повторно импортировать тот же Match ID вернёт сообщение
  «Матч уже импортирован.» вместо создания дубликата.

## Правила начисления очков

Реализовано в `src/config/scoring-rules.ts` (значения) и
`src/config/scoring-rules.schema.ts` (Zod-схема, валидирующая форму
конфига). **Изменение цифр не требует правок бизнес-логики** — вся логика
в `src/lib/scoring/scoring-service.ts` читает только из этого файла.

```ts
export const scoringRules = {
  placement: { 1: 12, 2: 9, 3: 7 /* ... стандартная таблица ALGS */ },
  killPoints: [
    { from: 1, to: 2, points: 1 },
    { from: 3, to: 4, points: 2 },
    { from: 5, to: 6, points: 3 },
  ],
};
```

`placement` по умолчанию — стандартная таблица очков ALGS (20 команд).
`killPoints` — кастомное правило проекта: килл в зоне 1–2 стоит 1 очко,
3–4 — 2 очка, 5–6 — 3 очка. `Total = Placement Points + Kill Points`.

## Как определяется зона (Ring) килла

Это самая важная часть проекта, и здесь **не используются предположения**:

1. `OverstatService` (`src/lib/overstat/overstat-client.ts`) получает список
   килов матча через Match API.
2. `LiveDataService` (`src/lib/overstat/live-data-service.ts`) получает
   таймлайн зон через Live Data API и строит из него список интервалов
   (`MatchTimeline`) — «зона N была активна с timestamp X до Y».
3. `RingResolver` (`src/lib/scoring/ring-resolver.ts`) — чистая функция,
   которая для timestamp килла ищет содержащий его интервал и возвращает
   номер зоны. Если таймлайн не покрывает timestamp — бросает ошибку, а не
   угадывает зону.
4. `ScoringService` (`src/lib/scoring/scoring-service.ts`) считает Kill
   Points/Placement Points/Total из уже определённых зон.

Обе части покрыты юнит-тестами (`*.test.ts` рядом с реализацией) плюс
интеграционный тест всего пайплайна импорта
(`src/lib/services/match-import-service.test.ts`) на временной SQLite-базе.

```bash
npm test
```

## Overstat API (важное допущение)

Спецификация не содержала точный контракт Overstat API (Match API и Live
Data API), только ссылку на них. Чтобы не гадать на месте, где это влияет
на корректность (определение Ring), архитектура сделана так, чтобы это
допущение было изолировано и легко заменялось:

- `src/types/overstat-api.ts` — Zod-схемы для _предполагаемого_ формата
  ответов Overstat (Match API: список команд/игроков/killFeed с
  timestamp'ами; Live Data API: список событий смены зоны). Это
  единственное место, где форма реального ответа вообще имеет значение.
- Всё остальное (`RingResolver`, `ScoringService`, `MatchImportService`,
  UI) работает с нормализованными доменными типами из `src/types/domain.ts`
  и никогда не видит формат Overstat напрямую.
- Базовый URL и пути эндпоинтов настраиваются через `.env`
  (`OVERSTAT_API_BASE_URL`, `OVERSTAT_MATCH_ENDPOINT`,
  `OVERSTAT_LIVE_DATA_ENDPOINT`) — при получении реальной документации
  Overstat нужно поправить только `src/types/overstat-api.ts` и, при
  необходимости, `src/lib/overstat/normalize.ts`.

Проверено локальным мок-сервером, отвечающим в этом формате — весь пайплайн
(импорт → определение Ring → подсчёт очков → турнирная таблица → защита от
повторного импорта) протестирован end-to-end в браузере.

## Архитектура

Модульная архитектура, разделение бизнес-логики и UI:

| Модуль                                                        | Ответственность                                                                    |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `OverstatService` (`lib/overstat/overstat-client.ts`)         | HTTP-запросы к Match API                                                           |
| `LiveDataService` (`lib/overstat/live-data-service.ts`)       | Получение Live Data, построение таймлайна зон                                      |
| `RingResolver` (`lib/scoring/ring-resolver.ts`)               | По timestamp определяет активную зону                                              |
| `ScoringService` (`lib/scoring/scoring-service.ts`)           | Kill Points, Placement Points, Total                                               |
| `MatchImportService` (`lib/services/match-import-service.ts`) | Оркестрация импорта: fetch → resolve Ring → score → persist, атомарно в транзакции |
| `TournamentService` (`lib/services/tournament-service.ts`)    | Пересчёт (агрегация) турнирной таблицы                                             |

Турнирная таблица не кэшируется отдельной сущностью — она агрегируется «на
лету» из `MatchResult` всех сыгранных матчей, поэтому «пересчёт после
импорта» происходит по построению, без отдельного шага инвалидации кэша.

### Server Actions vs API Routes

Выбраны **Route Handlers** (`src/app/api/**/route.ts`), а не Server
Actions:

- Спецификация явно требует TanStack Query на клиенте для мутаций
  (создание турнира, импорт матча) — TanStack Query ожидает
  fetch-совместимый API, что естественно ложится на Route Handlers.
- Route Handlers дают чёткую HTTP-семантику (коды статусов: `404` турнир
  не найден, `409` матч уже импортирован, `422` ошибка определения Ring/
  очков, `502` ошибка Overstat API) — это проще тестировать и переиспользовать
  вне браузера (curl, будущий CLI-импорт и т.д.), чем Server Actions.

## База данных

Prisma ORM, минимальные сущности по ТЗ: `Tournament`, `Match`, `Team`,
`Player`, `KillEvent`, `MatchResult` (`prisma/schema.prisma`).

Для локальной разработки используется **SQLite** (`DATABASE_URL="file:./dev.db"`)
через `@prisma/adapter-better-sqlite3` — так проект запускается одной
командой без внешней БД. Для продакшена спецификация допускает PostgreSQL:
смените `provider = "sqlite"` на `"postgresql"` в `prisma/schema.prisma`,
поставьте `@prisma/adapter-pg` вместо `@prisma/adapter-better-sqlite3` в
`src/lib/prisma.ts` и укажите Postgres-строку в `DATABASE_URL`.

## Стек технологий

Next.js (App Router) · React · TypeScript (строгая типизация, без `any`) ·
TailwindCSS · Prisma · SQLite/PostgreSQL · TanStack Query · Zod ·
React Hook Form · Vitest · ESLint + Prettier.

## Ограничения / что не реализовано в этой версии

Как и отмечено в самой спецификации, следующие пункты являются
дополнительными и намеренно оставлены вне MVP, чтобы не расширять объём
без явного запроса:

- **Авторизация** — приложение рассчитано на единственного организатора
  турнира (без системы пользователей/ролей).
- **Ручное редактирование результатов** — исправление спорного килла или
  замена автоматически определённой зоны вручную не реализованы; сейчас
  все данные приходят только из Overstat API/Live Data.

Обе точки не влияют на корректность основного алгоритма подсчёта очков и
могут быть добавлены поверх текущей архитектуры без её переработки:
ручное редактирование — как `PATCH` к уже созданным `KillEvent`/`MatchResult`
с пересчётом `TournamentService`, авторизация — как middleware поверх
существующих Route Handlers.
