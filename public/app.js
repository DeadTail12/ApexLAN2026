const tabs = document.querySelector("#view-tabs");
const columns = document.querySelector("#results-columns");
const message = document.querySelector("#stage-message");
const accessibleResults = document.querySelector("#accessible-results");
const connectionStatus = document.querySelector("#connection-status");
const previousButton = document.querySelector("#previous-view");
const nextButton = document.querySelector("#next-view");
const fullscreenButton = document.querySelector("#fullscreen-button");
const tournamentLabel = document.querySelector("#tournament-label");
const activeViewLabel = document.querySelector("#active-view-label");
const activeViewMeta = document.querySelector("#active-view-meta");
const playerStatsLink = document.querySelector("#player-stats-link");
const playerStatsLinkLabel = document.querySelector("#player-stats-link-label");
const playerStatsLinkIcon = document.querySelector("#player-stats-link-icon");

let state;
let activeView = location.hash.slice(1) || "overall";
let playerSort = { key: "damage", direction: "desc" };

const playerColumns = [
  { key: "playerName", label: "Игрок", type: "text" },
  { key: "teamName", label: "Команда", type: "text" },
  { key: "damage", label: "Урон", type: "number" },
  { key: "kills", label: "Киллы", type: "number" },
  { key: "assists", label: "Ассисты", type: "number" },
  { key: "knockdowns", label: "Нокдауны", type: "number" },
];

function currentViews() {
  return [
    { id: "overall", label: "Общий зачёт", rows: state.overall },
    ...state.matches.map((match) => ({
      id: match.id,
      label: `Игра ${match.number}`,
      rows: match.rows,
      match,
    })),
    {
      id: "stats",
      label: "Общий зачёт",
      rows: state.playerStats ?? [],
      playerStats: true,
    },
    ...state.matches.map((match) => ({
      id: `stats-${match.id}`,
      label: `Игра ${match.number}`,
      rows: match.playerStats ?? [],
      playerStats: true,
      match,
    })),
  ];
}

function selectView(id, replace = false) {
  const views = currentViews();
  activeView = views.some((view) => view.id === id) ? id : "overall";
  const url = activeView === "overall"
    ? `${location.pathname}${location.search}`
    : `#${activeView}`;
  history[replace ? "replaceState" : "pushState"](null, "", url);
  render();
}

function renderTabs(views, statsMode) {
  tabs.replaceChildren();
  for (const view of views.filter(
    (item) => Boolean(item.playerStats) === statsMode,
  )) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "view-tab";
    button.classList.toggle("is-active", view.id === activeView);
    button.textContent = view.label;
    button.addEventListener("click", () => selectView(view.id));
    tabs.append(button);
    if (view.id === activeView) {
      requestAnimationFrame(() =>
        button.scrollIntoView({ inline: "center", block: "nearest" }),
      );
    }
  }
}

function buildColumn(rows, startRank) {
  const section = document.createElement("section");
  section.className = `results-column${rows.length === 0 ? " is-all-empty" : ""}`;
  section.innerHTML = `
    <div class="column-head" aria-hidden="true">
      <span>Место</span><span>Название команды</span>
      <span><i>Киллы</i><i>Поинты</i></span>
    </div>`;

  const list = document.createElement("ol");
  list.className = "results-list";
  list.start = startRank;

  for (let offset = 0; offset < 10; offset += 1) {
    const rank = startRank + offset;
    const row = rows[offset];
    const item = document.createElement("li");
    item.className = `result-row${row ? "" : " is-empty"}${rank <= 3 ? " is-podium" : ""}`;
    if (!row) item.setAttribute("aria-hidden", "true");
    item.innerHTML = `
      <span class="rank-badge">${rank}</span>
      <span class="team-pill">${row ? escapeHtml(row.teamName) : ""}</span>
      <span class="score-pill">
        <b>${row ? row.kills : ""}</b>
        <b>${row ? row.totalPoints : ""}</b>
      </span>`;
    list.append(item);
  }

  section.append(list);
  return section;
}

function renderRows(rows) {
  columns.replaceChildren(
    buildColumn(rows.slice(0, 10), 1),
    buildColumn(rows.slice(10, 20), 11),
  );
}

function sortedPlayerStats(rows) {
  const column = playerColumns.find(({ key }) => key === playerSort.key);
  const direction = playerSort.direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const comparison = column.type === "text"
      ? String(a[column.key]).localeCompare(String(b[column.key]), "ru", {
          sensitivity: "base",
        })
      : Number(a[column.key]) - Number(b[column.key]);
    return comparison * direction ||
      String(a.playerName).localeCompare(String(b.playerName), "ru", {
        sensitivity: "base",
      });
  });
}

function selectPlayerSort(key) {
  const column = playerColumns.find((item) => item.key === key);
  if (!column) return;
  if (playerSort.key === key) {
    playerSort.direction = playerSort.direction === "asc" ? "desc" : "asc";
  } else {
    playerSort = {
      key,
      direction: column.type === "number" ? "desc" : "asc",
    };
  }
  render();
}

function renderPlayerStats(view) {
  const sortedRows = sortedPlayerStats(view.rows);
  const section = document.createElement("section");
  section.className = "player-stats";

  if (sortedRows.length === 0) {
    section.innerHTML = view.match
      ? `
      <div class="player-stats__empty">
        <strong>Для этой игры статистика недоступна</strong>
        <span>Матч был импортирован без статистики игроков.</span>
      </div>`
      : `
      <div class="player-stats__empty">
        <strong>Статистика игроков пока недоступна</strong>
        <span>Загрузите JSON матча через админку.</span>
      </div>`;
    columns.replaceChildren(section);
    return;
  }

  const table = document.createElement("table");
  table.className = "player-stats-table";
  table.innerHTML = `
    <thead>
      <tr>${playerColumns.map((column) => {
        const isActive = playerSort.key === column.key;
        const ariaSort = isActive
          ? playerSort.direction === "asc" ? "ascending" : "descending"
          : "none";
        const indicator = isActive
          ? playerSort.direction === "asc" ? "↑" : "↓"
          : "↕";
        return `<th scope="col" aria-sort="${ariaSort}"${column.type === "number" ? ' class="is-number"' : ""}>
          <button type="button" data-player-sort="${column.key}">
            ${column.label}<span aria-hidden="true">${indicator}</span>
          </button>
        </th>`;
      }).join("")}</tr>
    </thead>
    <tbody>${sortedRows.map((row) => `
      <tr>
        <td><strong>${escapeHtml(String(row.playerName))}</strong></td>
        <td><span class="player-team">${escapeHtml(String(row.teamName))}</span></td>
        <td class="is-number">${row.damage}</td>
        <td class="is-number">${row.kills}</td>
        <td class="is-number">${row.assists}</td>
        <td class="is-number">${row.knockdowns}</td>
      </tr>`).join("")}</tbody>`;

  for (const button of table.querySelectorAll("[data-player-sort]")) {
    button.addEventListener("click", () => selectPlayerSort(button.dataset.playerSort));
  }
  section.append(table);
  columns.replaceChildren(section);
}

function renderAccessibleTable(view) {
  if (view.playerStats) {
    accessibleResults.replaceChildren();
    return;
  }
  const rows = view.rows.slice(0, 20);
  accessibleResults.innerHTML = `
    <h1>${view.label}</h1>
    <table>
      <caption>Результаты APEX LAN</caption>
      <thead><tr><th>Место</th><th>Название команды</th><th>Киллы</th><th>Поинты</th></tr></thead>
      <tbody>${rows.map((row) => `<tr><td>${row.rank}</td><td>${escapeHtml(row.teamName)}</td><td>${row.kills}</td><td>${row.totalPoints}</td></tr>`).join("")}</tbody>
    </table>`;
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    "'": "&#039;",
    '"': "&quot;",
  })[character]);
}

function formatMatchDate(value) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function render() {
  const views = currentViews();
  if (!views.some((view) => view.id === activeView)) activeView = "overall";
  const active = views.find((view) => view.id === activeView);
  const statsMode = Boolean(active.playerStats);
  const heroLabel = statsMode ? `Статистика · ${active.label}` : active.label;

  renderTabs(views, statsMode);
  if (statsMode) renderPlayerStats(active);
  else renderRows(active.rows);
  renderAccessibleTable(active);
  tournamentLabel.textContent = state.tournamentName;
  activeViewLabel.textContent = heroLabel;
  activeViewMeta.textContent = statsMode
    ? active.match
      ? `${formatMatchDate(active.match.playedAt)} · ${active.rows.length} игроков`
      : `${state.matches.length} ${state.matches.length === 1 ? "игра" : "игр"} · ${active.rows.length} игроков`
    : active.match
      ? `${formatMatchDate(active.match.playedAt)} · ${active.rows.length} команд`
      : `${state.matches.length} ${state.matches.length === 1 ? "игра" : "игр"} · ${active.rows.length} команд`;
  playerStatsLink.classList.toggle("is-active", statsMode);
  playerStatsLink.setAttribute(
    "href",
    statsMode ? `${location.pathname}${location.search}` : "#stats",
  );
  playerStatsLink.setAttribute(
    "aria-label",
    statsMode ? "Вернуться к таблице" : "Открыть статистику игроков",
  );
  playerStatsLinkLabel.textContent = statsMode ? "Таблица" : "Статистика";
  playerStatsLinkIcon.innerHTML = statsMode
    ? '<path d="M4 5h16v14H4zM4 10h16M9 5v14" />'
    : '<path d="M5 20v-7h4v7M10 20V4h4v16M15 20v-11h4v11M3 20h18" />';
  document.title = `${heroLabel} — ${state.tournamentName}`;

  if (state.matches.length === 0) {
    message.innerHTML = '<span class="stage-message__eyebrow">РЕЗУЛЬТАТЫ</span><strong>Игры ещё не загружены</strong><a href="/admin">Перейти в админку</a>';
    message.classList.add("is-visible");
  } else {
    message.classList.remove("is-visible");
  }

  const groupViews = views.filter(
    (view) => Boolean(view.playerStats) === statsMode,
  );
  const activeIndex = groupViews.findIndex((view) => view.id === activeView);
  previousButton.disabled = groupViews.length < 2;
  nextButton.disabled = groupViews.length < 2;
  previousButton.onclick = () =>
    selectView(
      groupViews[(activeIndex - 1 + groupViews.length) % groupViews.length].id,
    );
  nextButton.onclick = () =>
    selectView(groupViews[(activeIndex + 1) % groupViews.length].id);
}

async function loadState({ quiet = false } = {}) {
  try {
    const response = await fetch("/api/state", { cache: "no-store" });
    if (!response.ok) throw new Error("Не удалось загрузить результаты");
    state = await response.json();
    selectView(activeView, true);
    connectionStatus.classList.remove("is-offline");
    connectionStatus.innerHTML = "<span></span> Данные актуальны";
  } catch {
    connectionStatus.classList.add("is-offline");
    connectionStatus.innerHTML = "<span></span> Нет связи с сервером";
    if (!quiet) {
      message.innerHTML = '<span class="stage-message__eyebrow">ОШИБКА</span><strong>Не удалось загрузить результаты</strong>';
      message.classList.add("is-visible");
    }
  }
}

function connectLiveUpdates() {
  const events = new EventSource("/api/events");
  events.addEventListener("update", () => loadState({ quiet: true }));
  events.addEventListener("open", () => {
    connectionStatus.classList.remove("is-offline");
    connectionStatus.innerHTML = "<span></span> Данные актуальны";
  });
  events.addEventListener("error", () => {
    connectionStatus.classList.add("is-offline");
    connectionStatus.innerHTML = "<span></span> Переподключаемся…";
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") previousButton.click();
  if (event.key === "ArrowRight") nextButton.click();
});
window.addEventListener("hashchange", () => {
  if (state) selectView(location.hash.slice(1) || "overall", true);
});
playerStatsLink.addEventListener("click", (event) => {
  if (!state) return;
  event.preventDefault();
  const active = currentViews().find((view) => view.id === activeView);
  if (active?.playerStats) {
    selectView(active.match ? active.match.id : "overall");
  } else {
    selectView(active?.match ? `stats-${active.match.id}` : "stats");
  }
});
fullscreenButton.addEventListener("click", async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
});

await loadState();
connectLiveUpdates();
