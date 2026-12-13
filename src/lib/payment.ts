import { createHmac, timingSafeEqual } from "node:crypto";

// ── Plans ─────────────────────────────────────────────────────────────────────
export const paymentPlans = {
  subject: { amount: 900,   label: "One Subject",                   price: 9   },
  bpsc:    { amount: 9900,  label: "BPSC TRE 4 PYQ",               price: 99  },
  gate:    { amount: 9900,  label: "GATE CS PYQ",                   price: 99  },
  all:     { amount: 29900, label: "All Subjects + GATE & BPSC PYQ", price: 299 },
} as const;

export type PaymentPlanId = keyof typeof paymentPlans;

// ── Pending payment cookie payload ────────────────────────────────────────────
export type PendingPayment = {
  orderId:   string;
  plan:      PaymentPlanId;
  subjects:  string[];
  userId:    string;
  expiresAt: number;
};

// ── HMAC signed cookie helpers (signed with RAZORPAY_KEY_SECRET) ──────────────
const secret = () => process.env.RAZORPAY_KEY_SECRET ?? "";

const sign = (value: string) =>
  createHmac("sha256", secret()).update(value).digest("base64url");

export function createSignedValue<T>(value: T): string {
  const encoded = Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${encoded}.${sign(encoded)}`;
}

export function readSignedValue<T>(value?: string): T | null {
  if (!value || !secret()) return null;
  const [encoded, signature] = value.split(".");
  if (!encoded || !signature) return null;
  const expected = sign(encoded);
  if (
    expected.length !== signature.length ||
    !timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
  ) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}
