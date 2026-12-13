import { NextRequest, NextResponse } from "next/server";
import { createWohoSession, readWohoSession } from "@/lib/woho-auth";

export function GET(request: NextRequest) {
  const ticket = request.nextUrl.searchParams.get("ticket") ?? undefined;
  const state  = request.nextUrl.searchParams.get("state") ?? "/payment";

  const user = readWohoSession(ticket);
  if (!user || !state.startsWith("/") || state.startsWith("//")) {
    return NextResponse.redirect(new URL("/payment?auth=failed", request.url));
  }

  const response = NextResponse.redirect(new URL(state, request.url));
  response.cookies.set(
    "wohopayment_user",
    createWohoSession({ ...user, expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000 }),
    {
      httpOnly: true,
      secure:   process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge:   30 * 24 * 60 * 60,
      path:     "/",
    }
  );
  return response;
}
