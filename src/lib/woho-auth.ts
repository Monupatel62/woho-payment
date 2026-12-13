import { createHmac, timingSafeEqual } from "node:crypto";

export type WohoUser = {
  userId: string;
  email: string;
  name: string;
  expiresAt: number;
};

const secret = () => process.env.WOHO_AUTH_CLIENT_SECRET ?? "";

const sign = (value: string) =>
  createHmac("sha256", secret()).update(value).digest("base64url");

export function createWohoSession(user: WohoUser): string {
  const payload = Buffer.from(JSON.stringify(user)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readWohoSession(value?: string): WohoUser | null {
  if (!value || !secret()) return null;
  const [payload, signature] = value.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload);
  if (
    expected.length !== signature.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  ) return null;
  try {
    const user = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as WohoUser;
    return user.userId && user.email && user.expiresAt > Date.now() ? user : null;
  } catch {
    return null;
  }
}

export function wohoLoginUrl(returnPath = "/payment"): string {
  const auth     = process.env.WOHO_AUTH_DOMAIN     ?? "https://auth.wohotech.in";
  const callback = process.env.WOHO_AUTH_REDIRECT_URI ?? "https://payment.wohotech.in/api/auth/callback/wohoauth";
  const clientId = process.env.WOHO_AUTH_CLIENT_ID   ?? "wohotest-payment";
  return `${auth}/api/sso/authorize?${new URLSearchParams({
    client_id:    clientId,
    redirect_uri: callback,
    state:        returnPath,
  })}`;
}
