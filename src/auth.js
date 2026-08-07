import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

export const ADMIN_COOKIE_NAME = "apex_admin_session";
const SESSION_TTL_SECONDS = 12 * 60 * 60;

function hash(value) {
  return createHash("sha256").update(value).digest();
}

function safeEqual(left, right) {
  return timingSafeEqual(hash(String(left)), hash(String(right)));
}

function parseCookies(header = "") {
  const cookies = new Map();
  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (name) cookies.set(name, value);
  }
  return cookies;
}

function isHttps(request) {
  return (
    Boolean(request.socket?.encrypted) ||
    request.headers?.["x-forwarded-proto"] === "https"
  );
}

export function createAdminAuth({ username, password }) {
  const configured =
    typeof username === "string" &&
    username.length > 0 &&
    typeof password === "string" &&
    password.length > 0;
  const signingKey = configured
    ? hash(`apex-lan-admin\0${username}\0${password}`)
    : randomBytes(32);

  function signature(payload) {
    return createHmac("sha256", signingKey)
      .update(payload)
      .digest("base64url");
  }

  function verifyCredentials(candidateUsername, candidatePassword) {
    if (!configured) return false;
    return (
      safeEqual(candidateUsername, username) &&
      safeEqual(candidatePassword, password)
    );
  }

  function createToken() {
    if (!configured) throw new Error("Admin credentials are not configured.");
    const payload = Buffer.from(
      JSON.stringify({
        username,
        expiresAt: Date.now() + SESSION_TTL_SECONDS * 1000,
        nonce: randomBytes(12).toString("base64url"),
      }),
    ).toString("base64url");
    return `${payload}.${signature(payload)}`;
  }

  function verifyToken(token) {
    if (!configured || typeof token !== "string") return false;
    const separator = token.lastIndexOf(".");
    if (separator <= 0) return false;
    const payload = token.slice(0, separator);
    const suppliedSignature = token.slice(separator + 1);
    if (!safeEqual(suppliedSignature, signature(payload))) return false;

    try {
      const parsed = JSON.parse(
        Buffer.from(payload, "base64url").toString("utf8"),
      );
      return (
        parsed.username === username &&
        Number.isFinite(parsed.expiresAt) &&
        parsed.expiresAt > Date.now()
      );
    } catch {
      return false;
    }
  }

  function isAuthenticated(request) {
    const cookies = parseCookies(request.headers?.cookie);
    return verifyToken(cookies.get(ADMIN_COOKIE_NAME));
  }

  function sessionCookie(request) {
    const secure = isHttps(request) ? "; Secure" : "";
    return `${ADMIN_COOKIE_NAME}=${createToken()}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}; Priority=High${secure}`;
  }

  function clearSessionCookie(request) {
    const secure = isHttps(request) ? "; Secure" : "";
    return `${ADMIN_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0; Priority=High${secure}`;
  }

  return {
    configured,
    username: configured ? username : null,
    verifyCredentials,
    verifyToken,
    isAuthenticated,
    sessionCookie,
    clearSessionCookie,
  };
}
