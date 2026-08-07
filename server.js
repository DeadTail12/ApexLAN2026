import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAdminAuth } from "./src/auth.js";
import { loadEnvFile } from "./src/env.js";
import { MatchAlreadyImportedError, TournamentStore } from "./src/store.js";
import {
  RingResolutionError,
  TelemetryParseError,
} from "./src/telemetry.js";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
await loadEnvFile(path.join(rootDir, ".env"));

const publicDir = path.join(rootDir, "public");
const dataFile = path.join(rootDir, "data", "tournament.json");
const store = new TournamentStore(dataFile);
const adminAuth = createAdminAuth({
  username: process.env.ADMIN_LOGIN,
  password: process.env.ADMIN_PASSWORD,
});
const sseClients = new Set();
const loginAttempts = new Map();
const MAX_BODY_BYTES = 50 * 1024 * 1024;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 10 * 60 * 1000;

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
  ".webp": "image/webp",
};

function sendJson(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function redirect(response, location) {
  response.writeHead(302, {
    Location: location,
    "Cache-Control": "no-store",
  });
  response.end();
}

function hasValidOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function requireAdmin(request, response) {
  if (!adminAuth.configured) {
    sendJson(response, 503, {
      error: "Доступ в админку не настроен. Заполните ADMIN_LOGIN и ADMIN_PASSWORD в .env.",
    });
    return false;
  }
  if (!adminAuth.isAuthenticated(request)) {
    sendJson(response, 401, { error: "Требуется вход в админку." });
    return false;
  }
  if (!hasValidOrigin(request)) {
    sendJson(response, 403, { error: "Запрос отклонён из-за неверного Origin." });
    return false;
  }
  return true;
}

function clientAddress(request) {
  return request.socket?.remoteAddress ?? "unknown";
}

function activeLoginLimit(request) {
  const key = clientAddress(request);
  const attempt = loginAttempts.get(key);
  if (!attempt) return null;
  if (attempt.resetAt <= Date.now()) {
    loginAttempts.delete(key);
    return null;
  }
  return attempt.count >= MAX_LOGIN_ATTEMPTS ? attempt : null;
}

function recordFailedLogin(request) {
  const key = clientAddress(request);
  const current = loginAttempts.get(key);
  if (!current || current.resetAt <= Date.now()) {
    loginAttempts.set(key, { count: 1, resetAt: Date.now() + LOGIN_WINDOW_MS });
    return;
  }
  current.count += 1;
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];

    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("Файл больше 50 МБ."), { status: 413 }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        reject(Object.assign(new Error("Не удалось прочитать JSON."), { status: 400 }));
      }
    });
    request.on("error", reject);
  });
}

function broadcastUpdate() {
  const message = `event: update\ndata: ${JSON.stringify({ updatedAt: store.state.updatedAt })}\n\n`;
  for (const response of sseClients) response.write(message);
}

function handleEvents(request, response) {
  response.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
  });
  response.write("retry: 3000\n\n");
  sseClients.add(response);
  request.on("close", () => sseClients.delete(response));
}

async function serveStatic(request, response, pathname) {
  let requestedPath = pathname;
  if (requestedPath === "/") requestedPath = "/index.html";
  if (requestedPath === "/admin" || requestedPath === "/admin/") {
    requestedPath = "/admin.html";
  }
  if (requestedPath === "/login" || requestedPath === "/login/") {
    requestedPath = "/login.html";
  }

  const filePath = path.resolve(publicDir, `.${decodeURIComponent(requestedPath)}`);
  if (!filePath.startsWith(`${publicDir}${path.sep}`)) {
    sendJson(response, 403, { error: "Доступ запрещён." });
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw Object.assign(new Error(), { code: "ENOENT" });
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[path.extname(filePath)] ?? "application/octet-stream",
      "Content-Length": fileStat.size,
      "Cache-Control": path.extname(filePath) === ".jpg" ? "public, max-age=86400" : "no-cache",
    });
    if (request.method === "HEAD") response.end();
    else createReadStream(filePath).pipe(response);
  } catch (error) {
    if (error.code === "ENOENT") {
      sendJson(response, 404, { error: "Страница не найдена." });
      return;
    }
    throw error;
  }
}

function sendApiError(response, error) {
  if (error instanceof MatchAlreadyImportedError) {
    sendJson(response, 409, { error: error.message });
    return;
  }
  if (
    error instanceof TelemetryParseError ||
    error instanceof RingResolutionError
  ) {
    sendJson(response, 422, { error: error.message });
    return;
  }
  sendJson(response, error.status ?? 500, {
    error: error.status ? error.message : "Внутренняя ошибка сервера.",
  });
  if (!error.status) console.error(error);
}

await store.load();

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, "http://localhost");
    const pathname = url.pathname;

    if (request.method === "GET" && pathname === "/api/auth/session") {
      const authenticated = adminAuth.isAuthenticated(request);
      sendJson(response, 200, {
        authenticated,
        configured: adminAuth.configured,
        username: authenticated ? adminAuth.username : null,
      });
      return;
    }
    if (request.method === "POST" && pathname === "/api/auth/login") {
      if (!adminAuth.configured) {
        sendJson(response, 503, {
          error: "Создайте .env и задайте ADMIN_LOGIN и ADMIN_PASSWORD, затем перезапустите сервер.",
        });
        return;
      }
      if (!hasValidOrigin(request)) {
        sendJson(response, 403, { error: "Запрос отклонён из-за неверного Origin." });
        return;
      }
      const limit = activeLoginLimit(request);
      if (limit) {
        const retryAfter = Math.max(
          1,
          Math.ceil((limit.resetAt - Date.now()) / 1000),
        );
        sendJson(
          response,
          429,
          { error: "Слишком много попыток входа. Попробуйте позже." },
          { "Retry-After": String(retryAfter) },
        );
        return;
      }

      const body = await readJsonBody(request);
      if (
        typeof body.login !== "string" ||
        typeof body.password !== "string" ||
        !adminAuth.verifyCredentials(body.login, body.password)
      ) {
        recordFailedLogin(request);
        sendJson(response, 401, { error: "Неверный логин или пароль." });
        return;
      }

      loginAttempts.delete(clientAddress(request));
      sendJson(
        response,
        200,
        { ok: true, username: adminAuth.username },
        { "Set-Cookie": adminAuth.sessionCookie(request) },
      );
      return;
    }
    if (request.method === "POST" && pathname === "/api/auth/logout") {
      sendJson(
        response,
        200,
        { ok: true },
        { "Set-Cookie": adminAuth.clearSessionCookie(request) },
      );
      return;
    }
    if (request.method === "GET" && pathname === "/api/state") {
      sendJson(response, 200, store.publicState());
      return;
    }
    if (request.method === "GET" && pathname === "/api/events") {
      handleEvents(request, response);
      return;
    }
    if (request.method === "POST" && pathname === "/api/matches") {
      if (!requireAdmin(request, response)) return;
      const body = await readJsonBody(request);
      const events = Array.isArray(body) ? body : body.events;
      const fileName = Array.isArray(body) ? "match.json" : body.fileName;
      if (!Array.isArray(events)) {
        sendJson(response, 400, { error: "Передайте JSON-массив в поле events." });
        return;
      }
      const match = await store.importMatch(
        events,
        typeof fileName === "string" ? fileName.slice(0, 240) : "match.json",
      );
      broadcastUpdate();
      sendJson(response, 201, { id: match.id, sourceMatchId: match.sourceMatchId });
      return;
    }
    if (request.method === "PATCH" && pathname === "/api/settings") {
      if (!requireAdmin(request, response)) return;
      const body = await readJsonBody(request);
      if (typeof body.tournamentName !== "string") {
        sendJson(response, 400, { error: "Укажите название турнира." });
        return;
      }
      await store.setTournamentName(body.tournamentName);
      broadcastUpdate();
      sendJson(response, 200, { ok: true });
      return;
    }
    if (request.method === "PATCH" && pathname === "/api/scoring") {
      if (!requireAdmin(request, response)) return;
      const body = await readJsonBody(request);
      const scoring = await store.setScoringRules(body);
      broadcastUpdate();
      sendJson(response, 200, { ok: true, scoring });
      return;
    }
    const matchRoute = pathname.match(/^\/api\/matches\/([^/]+)$/);
    if (request.method === "DELETE" && matchRoute) {
      if (!requireAdmin(request, response)) return;
      const deleted = await store.deleteMatch(decodeURIComponent(matchRoute[1]));
      if (!deleted) {
        sendJson(response, 404, { error: "Игра не найдена." });
        return;
      }
      broadcastUpdate();
      sendJson(response, 200, { ok: true });
      return;
    }
    if (pathname.startsWith("/api/")) {
      sendJson(response, 404, { error: "API-метод не найден." });
      return;
    }
    if (request.method === "GET" || request.method === "HEAD") {
      if (["/admin", "/admin/", "/admin.html"].includes(pathname)) {
        if (!adminAuth.isAuthenticated(request)) {
          redirect(response, "/login");
          return;
        }
      }
      if (["/login", "/login/", "/login.html"].includes(pathname)) {
        if (adminAuth.isAuthenticated(request)) {
          redirect(response, "/admin");
          return;
        }
      }
      await serveStatic(request, response, pathname);
      return;
    }

    sendJson(response, 405, { error: "Метод не поддерживается." });
  } catch (error) {
    sendApiError(response, error);
  }
});

const heartbeat = setInterval(() => {
  for (const response of sseClients) response.write(": heartbeat\n\n");
}, 20_000);

const port = Number.parseInt(process.env.PORT ?? "3000", 10);
const host = process.env.HOST ?? "0.0.0.0";
server.listen(port, host, () => {
  console.log(`Apex LAN Results: http://localhost:${port}`);
  console.log(`Admin:           http://localhost:${port}/admin`);
  if (!adminAuth.configured) {
    console.warn(
      "Admin access is disabled: set ADMIN_LOGIN and ADMIN_PASSWORD in .env.",
    );
  }
});

function shutdown() {
  clearInterval(heartbeat);
  for (const response of sseClients) response.end();
  server.close(() => process.exit(0));
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
