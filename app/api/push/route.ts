import { env } from "cloudflare:workers";
import { getLibreAerUser } from "../../libreaer-auth";

export const dynamic = "force-dynamic";

async function ensurePushTable() {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at INTEGER NOT NULL
  )`).run();
}

export async function GET(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  const publicKey = (env as unknown as { VAPID_PUBLIC_KEY?: string }).VAPID_PUBLIC_KEY;
  if (!publicKey) return Response.json({ error: "Push notifications are not configured" }, { status: 503 });
  return Response.json({ publicKey });
}

export async function POST(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  await ensurePushTable();
  const body = await request.json() as { endpoint?: string; keys?: { p256dh?: string; auth?: string }; timezone?: string };
  if (!body.endpoint || !body.keys?.p256dh || !body.keys.auth) return Response.json({ error: "Invalid push subscription" }, { status: 400 });
  const timezone = body.timezone || (request as Request & { cf?: { timezone?: string } }).cf?.timezone || "UTC";
  await env.DB.prepare(`INSERT INTO push_subscriptions (endpoint, user_id, p256dh, auth, timezone, created_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id, p256dh=excluded.p256dh, auth=excluded.auth, timezone=excluded.timezone`)
    .bind(body.endpoint, user.id, body.keys.p256dh, body.keys.auth, timezone, Date.now()).run();
  return Response.json({ saved: true });
}
