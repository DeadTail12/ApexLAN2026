const fileInput = document.querySelector("#match-file");
const form = document.querySelector("#upload-form");
const dropZone = document.querySelector("#drop-zone");
const dropTitle = document.querySelector("#drop-title");
const dropHint = document.querySelector("#drop-hint");
const uploadButton = document.querySelector("#upload-button");
const uploadMessage = document.querySelector("#upload-message");
const matchesList = document.querySelector("#matches-list");
const matchesSummary = document.querySelector("#matches-summary");
const nameForm = document.querySelector("#name-form");
const nameInput = document.querySelector("#tournament-name");
const confirmDialog = document.querySelector("#confirm-dialog");
const confirmCopy = document.querySelector("#confirm-copy");
const confirmDelete = document.querySelector("#confirm-delete");
const adminIdentity = document.querySelector("#admin-identity");
const logoutButton = document.querySelector("#logout-button");
const scoringForm = document.querySelector("#scoring-form");
const killPointsInput = document.querySelector("#kill-points");
const placementEditor = document.querySelector("#placement-editor");
const scoringSaveButton = document.querySelector("#scoring-save-button");
const scoringMessage = document.querySelector("#scoring-message");
const formulaKillPoints = document.querySelector("#formula-kill-points");

let selectedFile;
let state;
let pendingDeleteId;

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function setFile(file) {
  if (!file) return;
  selectedFile = file;
  fileInput.value = "";
  dropZone.classList.add("has-file");
  dropTitle.textContent = file.name;
  dropHint.textContent = `${formatBytes(file.size)} · готов к импорту`;
  uploadButton.disabled = false;
  uploadMessage.className = "form-message";
  uploadMessage.textContent = "";
}

function resetFile() {
  selectedFile = undefined;
  fileInput.value = "";
  dropZone.classList.remove("has-file");
  dropTitle.textContent = "Перетащите JSON сюда";
  dropHint.textContent = "или нажмите, чтобы выбрать файл · до 50 МБ";
  uploadButton.disabled = true;
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) {
    location.replace("/login");
    throw new Error("Сессия завершена. Войдите снова.");
  }
  if (!response.ok) throw new Error(payload.error || "Ошибка запроса");
  return payload;
}

async function uploadMatch(event) {
  event.preventDefault();
  if (!selectedFile) return;
  uploadButton.disabled = true;
  uploadButton.classList.add("is-loading");
  uploadMessage.className = "form-message is-visible";
  uploadMessage.textContent = "Читаем телеметрию и считаем очки…";

  try {
    const events = JSON.parse(await selectedFile.text());
    if (!Array.isArray(events)) throw new Error("Файл должен содержать JSON-массив событий.");
    await requestJson("/api/matches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: selectedFile.name, events }),
    });
    uploadMessage.className = "form-message is-visible is-success";
    uploadMessage.textContent = "Игра добавлена. Таблицы зрителей уже обновились.";
    resetFile();
    await loadState();
  } catch (error) {
    uploadMessage.className = "form-message is-visible is-error";
    uploadMessage.textContent = error instanceof SyntaxError ? "В файле некорректный JSON." : error.message;
    uploadButton.disabled = false;
  } finally {
    uploadButton.classList.remove("is-loading");
  }
}

function renderMatches() {
  nameInput.value = state.tournamentName;
  const count = state.matches.length;
  matchesSummary.textContent = count
    ? `${count} ${count === 1 ? "игра" : count < 5 ? "игры" : "игр"} · ${state.overall.length} команд в общем зачёте`
    : "Пока ни одной игры";
  matchesList.replaceChildren();

  if (count === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-matches";
    empty.innerHTML = '<span>0</span><strong>Здесь появится история игр</strong><p>Загрузите первый JSON в блоке выше.</p>';
    matchesList.append(empty);
    return;
  }

  for (const match of [...state.matches].reverse()) {
    const article = document.createElement("article");
    article.className = "match-row";
    const winner = match.rows[0];
    article.innerHTML = `
      <span class="match-row__number">${String(match.number).padStart(2, "0")}</span>
      <div class="match-row__main">
        <strong>Игра ${match.number}</strong>
        <span>${escapeHtml(match.sourceFileName)} · ${formatDate(match.playedAt)}</span>
      </div>
      <div class="match-row__winner"><span>ЛИДЕР ПО ОЧКАМ</span><strong>${escapeHtml(winner?.teamName ?? "—")}</strong></div>
      <div class="match-row__score"><span>ОЧКИ</span><strong>${winner?.totalPoints ?? 0}</strong></div>
      <a class="row-action" href="/#${match.id}" aria-label="Открыть игру ${match.number}" title="Открыть таблицу">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
      </a>
      <button class="row-action row-action--delete" data-delete="${match.id}" aria-label="Удалить игру ${match.number}" title="Удалить игру">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v7m4-7v7" /></svg>
      </button>`;
    article.querySelector("[data-delete]").addEventListener("click", () => {
      pendingDeleteId = match.id;
      confirmCopy.textContent = `Игра ${match.number} исчезнет из общего зачёта у всех зрителей.`;
      confirmDialog.showModal();
    });
    matchesList.append(article);
  }
}

function renderScoring() {
  killPointsInput.value = state.scoring.killPoints;
  formulaKillPoints.textContent = state.scoring.killPoints;
  placementEditor.replaceChildren();

  for (let place = 1; place <= 20; place += 1) {
    const label = document.createElement("label");
    label.className = `placement-field${place <= 3 ? " is-podium" : ""}`;
    label.innerHTML = `
      <span>${place}</span>
      <input
        type="number"
        min="0"
        max="999"
        step="1"
        inputmode="numeric"
        value="${state.scoring.placement[place]}"
        data-placement="${place}"
        aria-label="Очки за ${place} место"
        required
      />`;
    placementEditor.append(label);
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>'"]/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", '"': "&quot;",
  })[character]);
}

async function loadState() {
  try {
    state = await requestJson("/api/state", { cache: "no-store" });
    renderMatches();
    renderScoring();
  } catch (error) {
    matchesSummary.textContent = error.message;
  }
}

fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
form.addEventListener("submit", uploadMatch);
for (const eventName of ["dragenter", "dragover"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
}
for (const eventName of ["dragleave", "drop"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
}
dropZone.addEventListener("drop", (event) => setFile(event.dataTransfer.files[0]));

killPointsInput.addEventListener("input", () => {
  formulaKillPoints.textContent = killPointsInput.value || "0";
});

scoringForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const placement = {};
  for (const input of placementEditor.querySelectorAll("[data-placement]")) {
    placement[input.dataset.placement] = Number(input.value);
  }

  scoringSaveButton.disabled = true;
  scoringSaveButton.classList.add("is-loading");
  scoringMessage.className = "form-message is-visible";
  scoringMessage.textContent = "Пересчитываем все игры…";
  try {
    await requestJson("/api/scoring", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        killPoints: Number(killPointsInput.value),
        placement,
      }),
    });
    scoringMessage.className = "form-message is-visible is-success";
    scoringMessage.textContent = "Система очков сохранена. Все таблицы пересчитаны.";
    await loadState();
  } catch (error) {
    scoringMessage.className = "form-message is-visible is-error";
    scoringMessage.textContent = error.message;
  } finally {
    scoringSaveButton.disabled = false;
    scoringSaveButton.classList.remove("is-loading");
  }
});

nameForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = nameForm.querySelector("button");
  button.disabled = true;
  try {
    await requestJson("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tournamentName: nameInput.value }),
    });
    button.textContent = "Готово";
    setTimeout(() => (button.textContent = "Сохранить"), 1600);
  } catch (error) {
    button.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

confirmDelete.addEventListener("click", async (event) => {
  event.preventDefault();
  if (!pendingDeleteId) return;
  confirmDelete.disabled = true;
  try {
    await requestJson(`/api/matches/${encodeURIComponent(pendingDeleteId)}`, { method: "DELETE" });
    confirmDialog.close();
    await loadState();
  } catch (error) {
    confirmCopy.textContent = error.message;
  } finally {
    confirmDelete.disabled = false;
    pendingDeleteId = undefined;
  }
});

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    location.replace("/login");
  }
});

const session = await requestJson("/api/auth/session", { cache: "no-store" });
if (!session.authenticated) {
  location.replace("/login");
} else {
  adminIdentity.textContent = session.username;
  const liveEvents = new EventSource("/api/events");
  liveEvents.addEventListener("update", loadState);
  await loadState();
}
