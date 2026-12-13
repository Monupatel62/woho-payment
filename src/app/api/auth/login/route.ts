import { NextRequest, NextResponse } from "next/server";
import { wohoLoginUrl } from "@/lib/woho-auth";

export function GET(request: NextRequest) {
  const returnTo = request.nextUrl.searchParams.get("returnTo") ?? "/payment";
  const safePath =
    returnTo.startsWith("/") && !returnTo.startsWith("//") ? returnTo : "/payment";
  return NextResponse.redirect(wohoLoginUrl(safePath));
}
