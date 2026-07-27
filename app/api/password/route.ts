import { env } from "cloudflare:workers";
import { derivePassword, encode, equalBytes, getLibreAerUser, PASSWORD_ITERATIONS } from "../../libreaer-auth";

export const dynamic = "force-dynamic";

function decode(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

export async function GET(request: Request) {
  const user = await getLibreAerUser(request);
  return user ? Response.json({ hasPassword: true }) : Response.json({ error: "Authentication required" }, { status: 401 });
}

export async function POST(request: Request) {
  const user = await getLibreAerUser(request);
  if (!user) return Response.json({ error: "Authentication required" }, { status: 401 });
  const body = await request.json() as { currentPassword?: string; newPassword?: string };
  const currentPassword = body.currentPassword ?? "", newPassword = body.newPassword ?? "";
  if (newPassword.length < 10 || newPassword.length > 128) return Response.json({ error: "Use 10–128 characters for your new password." }, { status: 400 });
  const existing = await env.DB.prepare("SELECT password_hash, salt, iterations FROM app_users WHERE id = ?")
    .bind(user.id).first<{ password_hash: string; salt: string; iterations: number }>();
  if (!existing) return Response.json({ error: "Account not found." }, { status: 404 });
  const expected = decode(existing.password_hash), actual = await derivePassword(currentPassword, decode(existing.salt), existing.iterations);
  if (!equalBytes(expected, actual)) return Response.json({ error: "Current password is incorrect." }, { status: 403 });
  const salt = crypto.getRandomValues(new Uint8Array(16)), hash = await derivePassword(newPassword, salt, PASSWORD_ITERATIONS);
  await env.DB.prepare("UPDATE app_users SET password_hash = ?, salt = ?, iterations = ?, updated_at = ? WHERE id = ?")
    .bind(encode(hash), encode(salt), PASSWORD_ITERATIONS, Date.now(), user.id).run();
  return Response.json({ saved: true, hasPassword: true });
}
