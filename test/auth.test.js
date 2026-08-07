import assert from "node:assert/strict";
import test from "node:test";
import { ADMIN_COOKIE_NAME, createAdminAuth } from "../src/auth.js";

function requestWithCookie(cookie = "") {
  return { headers: { cookie }, socket: {} };
}

test("admin auth fails closed without credentials", () => {
  const auth = createAdminAuth({ username: undefined, password: undefined });
  assert.equal(auth.configured, false);
  assert.equal(auth.verifyCredentials("admin", "password"), false);
  assert.equal(auth.isAuthenticated(requestWithCookie()), false);
});

test("valid credentials issue a verifiable HttpOnly session", () => {
  const auth = createAdminAuth({ username: "organizer", password: "secret" });
  assert.equal(auth.verifyCredentials("organizer", "secret"), true);
  assert.equal(auth.verifyCredentials("organizer", "wrong"), false);

  const cookie = auth.sessionCookie(requestWithCookie());
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Strict/);

  const cookiePair = cookie.split(";")[0];
  assert.equal(cookiePair.startsWith(`${ADMIN_COOKIE_NAME}=`), true);
  assert.equal(auth.isAuthenticated(requestWithCookie(cookiePair)), true);
});

test("tampered session is rejected", () => {
  const auth = createAdminAuth({ username: "organizer", password: "secret" });
  const cookiePair = auth.sessionCookie(requestWithCookie()).split(";")[0];
  assert.equal(
    auth.isAuthenticated(requestWithCookie(`${cookiePair}tampered`)),
    false,
  );
});
