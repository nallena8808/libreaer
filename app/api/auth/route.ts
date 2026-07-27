import { env } from "cloudflare:workers";
import { createSession, deleteSession, derivePassword, encode, ensureAuthTables, equalBytes, getLibreAerUser, PASSWORD_ITERATIONS } from "../../libreaer-auth";

export const dynamic = "force-dynamic";

type StoredPassword = { password_hash: string; salt: string; iterations: number };
type LegacyAccount = StoredPassword & { email: string; username: string | null };

function decode(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

async function passwordMatches(password: string, stored: StoredPassword) {
  return equalBytes(await derivePassword(password, decode(stored.salt), stored.iterations), decode(stored.password_hash));
}

export async function GET(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  if (user.username.startsWith("device_")) {
    await deleteSession(request);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM user_profiles WHERE email = ?").bind(user.email),
      env.DB.prepare("DELETE FROM app_users WHERE id = ?").bind(user.id),
    ]);
    await env.PROFILE_PHOTOS.delete(`profiles/${encodeURIComponent(user.email.toLowerCase())}`);
    return Response.json({ error: "Create a LibreAer account to continue" }, { status: 401, headers: { "Set-Cookie": `${"libreaer_session"}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` } });
  }
  await deleteSession(request);
  return Response.json({ user }, { headers: { "Set-Cookie": await createSession(user.id) } });
}

export async function POST(request: Request) {
 try {
  await ensureAuthTables();
  const body = await request.json() as { action?: string; username?: string; email?: string; password?: string; identifier?: string };
  if (body.action === "logout") {
    return Response.json({ signedOut: true }, { headers: { "Set-Cookie": await deleteSession(request) } });
  }
  const password = body.password ?? "";
  if (password.length < 10 || password.length > 128) return Response.json({ error: "Use 10–128 characters for your password." }, { status: 400 });
  if (body.action === "signup") {
    const username = (body.username ?? "").trim().toLowerCase();
    const email = (body.email ?? "").trim().toLowerCase();
    if (!/^[a-z0-9_]{3,24}$/.test(username)) return Response.json({ error: "Username must be 3–24 letters, numbers, or underscores." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
    const duplicate = await env.DB.prepare("SELECT 1 AS found FROM app_users WHERE email = ? OR username = ?").bind(email, username).first();
    if (duplicate) return Response.json({ error: "That email or username is already registered." }, { status: 409 });
    const existingProfile = await env.DB.prepare("SELECT 1 AS found FROM user_profiles WHERE email = ?").bind(email).first();
    const legacy = existingProfile ? await env.DB.prepare("SELECT password_hash, salt, iterations FROM user_passwords WHERE email = ?").bind(email).first<StoredPassword>() : null;
    if (existingProfile && (!legacy || !await passwordMatches(password, legacy))) {
      return Response.json({ error: "This email has an existing LibreAer profile. Use the LibreAer password previously created for that profile." }, { status: 403 });
    }
    const salt = legacy ? decode(legacy.salt) : crypto.getRandomValues(new Uint8Array(16));
    const iterations = legacy?.iterations ?? PASSWORD_ITERATIONS;
    const hash = legacy ? decode(legacy.password_hash) : await derivePassword(password, salt, iterations);
    const id = crypto.randomUUID(), now = Date.now();
    await env.DB.prepare("INSERT INTO app_users (id, email, username, password_hash, salt, iterations, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, email, username, encode(hash), encode(salt), iterations, now, now).run();
    return Response.json({ user: { id, email, username } }, { status: 201, headers: { "Set-Cookie": await createSession(id) } });
  }
  if (body.action === "login") {
    const identifier = (body.identifier ?? "").trim().toLowerCase();
    let user = await env.DB.prepare("SELECT id, email, username, password_hash, salt, iterations FROM app_users WHERE email = ? OR username = ?")
      .bind(identifier, identifier).first<{ id: string; email: string; username: string } & StoredPassword>();
    if (!user) {
      const legacy = await env.DB.prepare(`SELECT user_profiles.email, user_profiles.username,
        user_passwords.password_hash, user_passwords.salt, user_passwords.iterations
        FROM user_profiles JOIN user_passwords ON user_passwords.email = user_profiles.email
        WHERE lower(user_profiles.email) = ? OR lower(user_profiles.username) = ?`)
        .bind(identifier, identifier).first<LegacyAccount>();
      if (legacy && await passwordMatches(password, legacy)) {
        let username = (legacy.username ?? legacy.email.split("@")[0]).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 24);
        if (username.length < 3) username = `user_${crypto.randomUUID().slice(0, 8)}`;
        const conflict = await env.DB.prepare("SELECT 1 AS found FROM app_users WHERE username = ?").bind(username).first();
        if (conflict) username = `${username.slice(0, 15)}_${crypto.randomUUID().slice(0, 8)}`;
        const id = crypto.randomUUID(), now = Date.now();
        await env.DB.prepare("INSERT INTO app_users (id, email, username, password_hash, salt, iterations, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
          .bind(id, legacy.email.toLowerCase(), username, legacy.password_hash, legacy.salt, legacy.iterations, now, now).run();
        user = { id, email: legacy.email.toLowerCase(), username, password_hash: legacy.password_hash, salt: legacy.salt, iterations: legacy.iterations };
      }
    }
    if (!user || !await passwordMatches(password, user)) return Response.json({ error: "Incorrect username/email or password." }, { status: 401 });
    return Response.json({ user: { id: user.id, email: user.email, username: user.username } }, { headers: { "Set-Cookie": await createSession(user.id) } });
  }
  return Response.json({ error: "Unsupported action" }, { status: 400 });
 } catch (error) {
  console.error("LibreAer authentication failed", error);
  return Response.json({ error: "The account service is temporarily unavailable. Please try again." }, { status: 500 });
 }
}
