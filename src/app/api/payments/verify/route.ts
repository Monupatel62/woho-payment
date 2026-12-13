import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { readSignedValue, type PendingPayment } from "@/lib/payment";
import { readWohoSession } from "@/lib/woho-auth";

export const runtime = "nodejs";

type RazorpayCallback = {
  razorpay_order_id:   string;
  razorpay_payment_id: string;
  razorpay_signature:  string;
};

export async function POST(request: NextRequest) {
  try {
    const payment = (await request.json()) as RazorpayCallback;

    // ── Read cookies ──────────────────────────────────────────────────────────
    const pending = readSignedValue<PendingPayment>(
      request.cookies.get("wohopayment_pending")?.value
    );
    const user = readWohoSession(request.cookies.get("wohopayment_user")?.value);
    const secret = process.env.RAZORPAY_KEY_SECRET;

    // ── Guards ────────────────────────────────────────────────────────────────
    if (
      !pending || !user || !secret ||
      pending.userId   !== user.userId ||
      pending.expiresAt < Date.now() ||
      pending.orderId  !== payment.razorpay_order_id
    ) {
      return NextResponse.json(
        { error: "Payment verification failed. Session mismatch." },
        { status: 400 }
      );
    }

    // ── Verify Razorpay signature ─────────────────────────────────────────────
    const expectedSig = createHmac("sha256", secret)
      .update(`${payment.razorpay_order_id}|${payment.razorpay_payment_id}`)
      .digest("hex");

    if (
      expectedSig.length !== payment.razorpay_signature.length ||
      !timingSafeEqual(
        Buffer.from(expectedSig),
        Buffer.from(payment.razorpay_signature)
      )
    ) {
      return NextResponse.json(
        { error: "Invalid payment signature." },
        { status: 400 }
      );
    }

    // ── Notify WohoAuth — store entitlement ───────────────────────────────────
    const authDomain     = process.env.WOHO_AUTH_DOMAIN          ?? "https://auth.wohotech.in";
    const serviceSecret  = process.env.WOHO_PAYMENT_SERVICE_SECRET;

    if (!serviceSecret) {
      console.error("[verify] WOHO_PAYMENT_SERVICE_SECRET not set");
      return NextResponse.json(
        { error: "Payment service misconfigured." },
        { status: 503 }
      );
    }

    const entitlement = await fetch(`${authDomain}/api/entitlements`, {
      method:  "POST",
      headers: {
        "Content-Type":           "application/json",
        "x-woho-payment-secret":  serviceSecret,
      },
      body: JSON.stringify({
        userId:            user.userId,
        plan:              pending.plan,
        subjects:          pending.subjects,
        razorpayOrderId:   payment.razorpay_order_id,
        razorpayPaymentId: payment.razorpay_payment_id,
      }),
    });

    if (!entitlement.ok) {
      console.error("[verify] entitlement API error:", await entitlement.text());
      return NextResponse.json(
        { error: "Payment received but access grant failed. Contact support." },
        { status: 502 }
      );
    }

    // ── Clear pending cookie, return redirect ─────────────────────────────────
    const redirectTo =
      process.env.TEST_APP_URL ?? "https://test-series.wohotech.in";

    const result = NextResponse.json({ success: true, redirectTo });
    result.cookies.delete("wohopayment_pending");
    return result;
  } catch (error) {
    console.error("[verify] error:", error);
    return NextResponse.json(
      { error: "Payment verification failed. No access was granted." },
      { status: 400 }
    );
  }
}
