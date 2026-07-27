import { env } from "cloudflare:workers";
import { getLibreAerUser } from "../../libreaer-auth";

export const dynamic = "force-dynamic";

type ProfileEnvelope = { profile?: Record<string, unknown> };

async function ensureTable() {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS user_profiles (
    email TEXT PRIMARY KEY NOT NULL,
    username TEXT UNIQUE,
    payload TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`).run();
}

function photoKey(email: string) {
  return `profiles/${encodeURIComponent(email.toLowerCase())}`;
}

export async function GET(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  await ensureTable();
  const row = await env.DB.prepare("SELECT payload FROM user_profiles WHERE email = ?")
    .bind(user.email).first<{ payload: string }>();
  if (!row) return Response.json({ profile: null });
  const profile = JSON.parse(row.payload) as Record<string, unknown>;
  const photo = await env.PROFILE_PHOTOS.get(photoKey(user.email));
  if (photo) {
    const bytes = new Uint8Array(await photo.arrayBuffer());
    let binary = "";
    for (const byte of bytes) binary += String.fromCharCode(byte);
    profile.profilePhoto = `data:${photo.httpMetadata?.contentType ?? "image/jpeg"};base64,${btoa(binary)}`;
  }
  return Response.json({ profile });
}

export async function PUT(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  const body = await request.json() as ProfileEnvelope;
  if (!body.profile || typeof body.profile !== "object") {
    return Response.json({ error: "Invalid profile" }, { status: 400 });
  }
  await ensureTable();
  const profile = { ...body.profile };
  const patient = profile.patient as Record<string, unknown> | undefined;
  const username = user.username;
  profile.patient = { ...(patient ?? {}), username, email: user.email };
  const photo = typeof profile.profilePhoto === "string" ? profile.profilePhoto : "";
  delete profile.profilePhoto;
  const match = /^data:(image\/(?:png|jpeg|webp));base64,(.+)$/.exec(photo);
  if (match) {
    const binary = atob(match[2]);
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0));
    await env.PROFILE_PHOTOS.put(photoKey(user.email), bytes, { httpMetadata: { contentType: match[1] } });
  } else if (photo === "") {
    await env.PROFILE_PHOTOS.delete(photoKey(user.email));
  }
  try {
    await env.DB.prepare(`INSERT INTO user_profiles (email, username, payload, updated_at)
      VALUES (?, ?, ?, ?) ON CONFLICT(email) DO UPDATE SET username = excluded.username, payload = excluded.payload, updated_at = excluded.updated_at`)
      .bind(user.email, username, JSON.stringify(profile), Date.now()).run();
  } catch {
    return Response.json({ error: "That username is already taken." }, { status: 409 });
  }
  return Response.json({ saved: true });
}
