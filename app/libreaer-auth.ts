import { env } from "cloudflare:workers";

export const PASSWORD_ITERATIONS = 50_000;
export const SESSION_COOKIE = "libreaer_session";
// Browsers cap persistent cookies at roughly 400 days. The auth endpoint
// renews this on each return visit, so active users remain signed in until
// they explicitly sign out.
const SESSION_DAYS = 400;

export type LibreAerUser = { id: string; email: string; username: string };

export async function ensureAuthTables() {
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS app_users (
      id TEXT PRIMARY KEY NOT NULL,
      email TEXT UNIQUE NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      iterations INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`),
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS app_sessions (
      token_hash TEXT PRIMARY KEY NOT NULL,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx ON app_sessions (user_id)"),
  ]);
}

export function encode(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export async function derivePassword(password: string, salt: Uint8Array, iterations = PASSWORD_ITERATIONS) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, material, 256);
  return new Uint8Array(bits);
}

export function equalBytes(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= left[index] ^ right[index];
  return difference === 0;
}

async function tokenHash(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return encode(new Uint8Array(digest));
}

function cookieValue(request: Request, name: string) {
  const cookies = request.headers.get("cookie") ?? "";
  for (const part of cookies.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return decodeURIComponent(value.join("="));
  }
  return "";
}

export async function getLibreAerUser(request: Request): Promise<LibreAerUser | null> {
  await ensureAuthTables();
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token) return null;
  const hash = await tokenHash(token);
  const now = Date.now();
  const row = await env.DB.prepare(`SELECT app_users.id, app_users.email, app_users.username
    FROM app_sessions JOIN app_users ON app_users.id = app_sessions.user_id
    WHERE app_sessions.token_hash = ? AND app_sessions.expires_at > ?`)
    .bind(hash, now).first<LibreAerUser>();
  return row ?? null;
}

export async function createSession(userId: string) {
  const token = encode(crypto.getRandomValues(new Uint8Array(32))).replace(/=+$/g, "");
  const hash = await tokenHash(token);
  const now = Date.now();
  const maxAge = SESSION_DAYS * 86400;
  await env.DB.prepare("INSERT INTO app_sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)")
    .bind(hash, userId, now + maxAge * 1000, now).run();
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

export async function deleteSession(request: Request) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token) await env.DB.prepare("DELETE FROM app_sessions WHERE token_hash = ?").bind(await tokenHash(token)).run();
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}
