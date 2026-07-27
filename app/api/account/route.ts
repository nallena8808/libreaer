import { env } from "cloudflare:workers";
import { derivePassword, equalBytes, getLibreAerUser } from "../../libreaer-auth";

export const dynamic = "force-dynamic";

function decode(value: string) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

function photoKey(email: string) {
  return `profiles/${encodeURIComponent(email.toLowerCase())}`;
}

export async function POST(request: Request) {
  try {
    const user = await getLibreAerUser(request);
    if (!user)
      return Response.json(
        { error: "Your session has expired. Please sign in again." },
        { status: 401 },
      );
    const body = (await request.json()) as {
      email?: string;
      currentPassword?: string;
    };
    const email = (body.email ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return Response.json(
        { error: "Enter a valid email address." },
        { status: 400 },
      );
    if (email === user.email) return Response.json({ saved: true, email });

    const existing = await env.DB.prepare(
      "SELECT password_hash, salt, iterations FROM app_users WHERE id = ?",
    )
      .bind(user.id)
      .first<{ password_hash: string; salt: string; iterations: number }>();
    if (!existing)
      return Response.json(
        { error: "Account not found." },
        { status: 404 },
      );
    const actual = await derivePassword(
      body.currentPassword ?? "",
      decode(existing.salt),
      existing.iterations,
    );
    if (!equalBytes(actual, decode(existing.password_hash)))
      return Response.json(
        { error: "Current password is incorrect." },
        { status: 403 },
      );

    const duplicate = await env.DB.prepare(
      "SELECT 1 AS found FROM app_users WHERE email = ? AND id <> ?",
    )
      .bind(email, user.id)
      .first();
    if (duplicate)
      return Response.json(
        { error: "That email address is already registered." },
        { status: 409 },
      );

    const photo = await env.PROFILE_PHOTOS.get(photoKey(user.email));
    if (photo) {
      await env.PROFILE_PHOTOS.put(
        photoKey(email),
        await photo.arrayBuffer(),
        { httpMetadata: photo.httpMetadata },
      );
      await env.PROFILE_PHOTOS.delete(photoKey(user.email));
    }
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE app_users SET email = ?, updated_at = ? WHERE id = ?",
      ).bind(email, Date.now(), user.id),
      env.DB.prepare(
        "UPDATE user_profiles SET email = ? WHERE email = ?",
      ).bind(email, user.email),
    ]);
    return Response.json({ saved: true, email });
  } catch (error) {
    console.error("Email update failed", error);
    return Response.json(
      { error: "Email could not be updated. Please try again." },
      { status: 500 },
    );
  }
}
