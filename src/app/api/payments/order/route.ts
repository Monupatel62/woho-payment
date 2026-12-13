import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createSignedValue,
  paymentPlans,
  type PaymentPlanId,
  type PendingPayment,
} from "@/lib/payment";
import { purchasableSubjects } from "@/lib/subjects";
import { readWohoSession } from "@/lib/woho-auth";

export const runtime = "nodejs";

const schema = z.object({
  plan:     z.enum(["subject", "bpsc", "gate", "all"]),
  subjects: z.array(z.string()).optional(),
});

export async function POST(request: NextRequest) {
  try {
    // ── Payment mode guard ────────────────────────────────────────────────────
    if (process.env.PAYMENT_MODE?.toLowerCase() !== "live") {
      return NextResponse.json({ error: "Payments are not live yet." }, { status: 503 });
    }

    // ── Auth guard ────────────────────────────────────────────────────────────
    const userCookie = request.cookies.get("wohopayment_user")?.value;
    const user = readWohoSession(userCookie);
    if (!user) {
      return NextResponse.json(
        { error: "Please sign in with WohoAuth before payment." },
        { status: 401 }
      );
    }

    // ── Validate body ─────────────────────────────────────────────────────────
    const body = schema.parse(await request.json());
    const selected =
      body.plan === "subject" ? [...new Set(body.subjects ?? [])] : [];

    if (
      body.plan === "subject" &&
      (!selected.length ||
        selected.some(
          (s) => !purchasableSubjects.includes(s as typeof purchasableSubjects[number])
        ))
    ) {
      return NextResponse.json({ error: "Choose at least one valid subject." }, { status: 400 });
    }

    // ── Keys ──────────────────────────────────────────────────────────────────
    const keyId     = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Payment configuration is unavailable." }, { status: 503 });
    }

    // ── Compute amount ────────────────────────────────────────────────────────
    const config = paymentPlans[body.plan];
    const amount =
      body.plan === "subject" ? selected.length * config.amount : config.amount;

    // ── Create Razorpay order ─────────────────────────────────────────────────
    const rzpResponse = await fetch("https://api.razorpay.com/v1/orders", {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
      },
      body: JSON.stringify({
        amount,
        currency: "INR",
        receipt:  `woho_${randomUUID().replaceAll("-", "").slice(0, 28)}`,
        notes: {
          product:     body.plan,
          subjects:    selected.join(","),
          wohoUserId:  user.userId,
        },
      }),
    });

    if (!rzpResponse.ok) {
      const err = await rzpResponse.text();
      console.error("[order] razorpay error:", err);
      throw new Error("Razorpay order creation failed");
    }

    const order = (await rzpResponse.json()) as {
      id: string;
      amount: number;
      currency: string;
    };

    // ── Set pending cookie ────────────────────────────────────────────────────
    const pending: PendingPayment = {
      orderId:   order.id,
      plan:      body.plan as PaymentPlanId,
      subjects:  selected,
      userId:    user.userId,
      expiresAt: Date.now() + 30 * 60 * 1000,
    };

    const description =
      selected.length
        ? `${selected.length} subject${selected.length === 1 ? "" : "s"}`
        : config.label;

    const result = NextResponse.json({
      orderId:     order.id,
      amount:      order.amount,
      currency:    order.currency,
      keyId,
      name:        "WohoTest",
      description,
    });

    result.cookies.set("wohopayment_pending", createSignedValue(pending), {
      httpOnly: true,
      sameSite: "lax",
      secure:   process.env.NODE_ENV === "production",
      maxAge:   1800,
      path:     "/",
    });

    return result;
  } catch (error) {
    console.error("[order] error:", error);
    return NextResponse.json({ error: "Unable to start payment. Please try again." }, { status: 400 });
  }
}
