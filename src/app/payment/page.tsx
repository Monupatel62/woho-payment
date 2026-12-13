"use client";

import { useEffect, useState } from "react";
import { purchasableSubjects } from "@/lib/subjects";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

const plans = [
  {
    id:      "subject" as const,
    title:   "One Subject",
    price:   9,
    detail:  "Unlock every practice test of your selected subjects.",
  },
  {
    id:       "bpsc" as const,
    title:    "BPSC TRE 4 PYQ",
    price:    99,
    detail:   "BPSC Computer Science previous year question papers.",
    includes: ["TRE 1", "TRE 2", "TRE 3", "TRE 4"],
  },
  {
    id:       "gate" as const,
    title:    "GATE CS PYQ",
    price:    99,
    detail:   "GATE CSE year-wise PYQ access with detailed solutions.",
    includes: ["Year-wise papers", "MCQ, MSQ and NAT"],
  },
  {
    id:       "all" as const,
    title:    "All Subjects + PYQ",
    price:    299,
    detail:   "Complete WohoTest access — all subjects, GATE & BPSC PYQ.",
    includes: [...purchasableSubjects, "GATE CS PYQ", "BPSC TRE PYQ"],
  },
] as const;

type PlanId = typeof plans[number]["id"];

function loadCheckoutScript(): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const script = document.createElement("script");
    script.src     = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload  = () => resolve();
    script.onerror = () => reject(new Error("Payment checkout could not load. Check your connection."));
    document.body.appendChild(script);
  });
}

export default function PaymentPage() {
  const testAppUrl = process.env.NEXT_PUBLIC_TEST_APP_URL ?? "https://test-series.wohotech.in";

  const [subjects, setSubjects]   = useState<string[]>([purchasableSubjects[0]]);
  const [busy, setBusy]           = useState<PlanId | null>(null);
  const [message, setMessage]     = useState("");
  const [isError, setIsError]     = useState(false);

  const subjectTotal = subjects.length * 9;

  useEffect(() => {
    void loadCheckoutScript().catch((err: Error) => {
      setMessage(err.message);
      setIsError(true);
    });
  }, []);

  function toggleSubject(subject: string) {
    setSubjects((current) =>
      current.includes(subject)
        ? current.filter((s) => s !== subject)
        : [...current, subject]
    );
  }

  async function buy(planId: PlanId) {
    setBusy(planId);
    setMessage("");
    setIsError(false);

    try {
      // 1. Create order
      const orderRes = await fetch("/api/payments/order", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({
          plan:     planId,
          ...(planId === "subject" ? { subjects } : {}),
        }),
      });

      const order = await orderRes.json() as {
        orderId: string; amount: number; currency: string;
        keyId: string;  name: string;   description: string;
        error?: string;
      };

      if (!orderRes.ok) throw new Error(order.error ?? "Order creation failed.");

      // 2. Load Razorpay checkout
      await loadCheckoutScript();
      if (!window.Razorpay) throw new Error("Payment checkout could not load.");

      // 3. Open Razorpay modal
      new window.Razorpay({
        key:         order.keyId,
        amount:      order.amount,
        currency:    order.currency,
        name:        order.name,
        description: order.description,
        order_id:    order.orderId,
        theme:       { color: "#3447b8" },
        modal:       { ondismiss: () => setBusy(null) },
        handler: async (response: unknown) => {
          // 4. Verify payment
          const verifyRes = await fetch("/api/payments/verify", {
            method:  "POST",
            headers: { "Content-Type": "application/json" },
            body:    JSON.stringify(response),
          });

          const verified = await verifyRes.json() as {
            success?: boolean; redirectTo?: string; error?: string;
          };

          if (!verifyRes.ok) {
            setIsError(true);
            setMessage(verified.error ?? "Verification failed.");
            setBusy(null);
            return;
          }

          // 5. Redirect back to WohoTest
          window.location.assign(verified.redirectTo ?? testAppUrl);
        },
      }).open();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Payment failed.");
      setBusy(null);
    }
  }

  const isBusy = busy !== null;

  return (
    <main>
      {/* Header */}
      <header className="header">
        <a className="brand" href={testAppUrl}>
          <span className="brand-mark">W</span>
          <b>WohoTest</b>
        </a>
        <a className="back" href={testAppUrl}>← Back to tests</a>
      </header>

      {/* Hero */}
      <section className="hero">
        <span className="eyebrow">SIMPLE PRICING</span>
        <h1>Unlock your test series.</h1>
        <p>Sign in with WohoAuth, then pay securely through Razorpay.</p>
        <a className="login" href="/api/auth/login">Sign in with WohoAuth</a>
      </section>

      {/* Pricing cards */}
      <section className="pricing">
        {plans.map((plan) => {
          const price   = plan.id === "subject" ? subjectTotal : plan.price;
          const loading = busy === plan.id;

          return (
            <article className="card" key={plan.id}>
              <h2>{plan.title}</h2>
              <div className="price">₹{price}</div>
              <p>{plan.detail}</p>

              {"includes" in plan && (
                <ul className="includes">
                  {plan.includes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}

              {plan.id === "subject" && (
                <div className="subjects">
                  {purchasableSubjects.map((subject) => (
                    <label key={subject}>
                      <input
                        type="checkbox"
                        checked={subjects.includes(subject)}
                        onChange={() => toggleSubject(subject)}
                      />
                      {subject}
                    </label>
                  ))}
                </div>
              )}

              <button
                className="primary"
                disabled={isBusy || (plan.id === "subject" && subjects.length === 0)}
                onClick={() => buy(plan.id)}
              >
                {loading ? "Opening checkout…" : `Pay ₹${price}`}
              </button>
            </article>
          );
        })}
      </section>

      {message && (
        <p className={`message${isError ? " error" : ""}`}>{message}</p>
      )}
    </main>
  );
}
