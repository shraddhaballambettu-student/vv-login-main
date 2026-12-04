import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { Request, Response } from "express";

const sessionCookieName = "vvSession";
const sessionDurationMs = 24 * 60 * 60 * 1000;
const rememberedSessionDurationMs = 30 * 24 * 60 * 60 * 1000;
const configuredSecret = process.env.SESSION_SECRET;
if (configuredSecret && Buffer.byteLength(configuredSecret) < 32) {
  throw new Error("SESSION_SECRET must be at least 32 bytes long.");
}

const sessionSecret = configuredSecret
  ? Buffer.from(configuredSecret)
  : randomBytes(32);

if (!configuredSecret) {
  console.warn("SESSION_SECRET is not set; sessions will expire when the server restarts.");
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: sessionDurationMs,
};

function sign(value: string): Buffer {
  return createHmac("sha256", sessionSecret).update(value).digest();
}

export function createSessionToken(
  userId: string,
  durationMs = sessionDurationMs
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      exp: Math.floor(Date.now() / 1000) + durationMs / 1000,
    })
  ).toString("base64url");
  const value = `v1.${payload}`;
  return `${value}.${sign(value).toString("base64url")}`;
}

export function getSessionUserId(req: Pick<Request, "headers">): string | null {
  const cookies = req.headers.cookie?.split(";") ?? [];
  const sessionCookies = cookies
    .map((cookie) => cookie.trim())
    .filter((cookie) => cookie.startsWith(`${sessionCookieName}=`));

  if (sessionCookies.length !== 1) return null;

  const token = sessionCookies[0].slice(sessionCookieName.length + 1);
  const [version, payload, encodedSignature, ...extraParts] = token.split(".");
  if (!version || !payload || !encodedSignature || extraParts.length > 0 || version !== "v1") {
    return null;
  }

  const value = `${version}.${payload}`;
  const expectedSignature = sign(value);
  const actualSignature = Buffer.from(encodedSignature, "base64url");
  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    return null;
  }

  try {
    const claims: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (
      typeof claims !== "object" ||
      claims === null ||
      !("sub" in claims) ||
      !("exp" in claims) ||
      typeof claims.sub !== "string" ||
      !/^[a-f\d]{24}$/i.test(claims.sub) ||
      typeof claims.exp !== "number" ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return claims.sub;
  } catch {
    return null;
  }
}

export function setSessionCookie(
  res: Response,
  userId: string,
  rememberMe = false
): void {
  const durationMs = rememberMe ? rememberedSessionDurationMs : sessionDurationMs;
  res.cookie(
    sessionCookieName,
    createSessionToken(userId, durationMs),
    { ...sessionCookieOptions, maxAge: durationMs }
  );
}

export function clearSessionCookie(res: Response): void {
  const { maxAge: _maxAge, ...clearOptions } = sessionCookieOptions;
  res.clearCookie(sessionCookieName, clearOptions);
}
