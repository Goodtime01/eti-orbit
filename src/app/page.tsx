"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";

export default function LandingPage() {
  const [loadingTier, setLoadingTier] = useState<string | null>(null);

  async function startCheckout(tier: "solo" | "pro") {
    setLoadingTier(tier);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tier }),
      });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      if (data.checkoutUrl) window.location.href = data.checkoutUrl;
      else alert(data.error || "Could not start Paystack checkout.");
    } finally {
      setLoadingTier(null);
    }
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <nav className="mx-auto flex max-w-6xl items-center justify-between border-b border-neutral-900 px-6 py-5">
        <span className="font-mono text-sm font-bold uppercase tracking-widest">Eti’s Orbit</span>
        <div className="flex items-center gap-6 text-sm">
          <a href="#pricing" className="text-neutral-400 hover:text-white">Pricing</a>
          <Link
            href="/dashboard"
            className="border border-white px-4 py-1.5 font-mono text-xs uppercase hover:bg-white hover:text-black"
          >
            Open Studio
          </Link>
        </div>
      </nav>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <p className="mb-4 font-mono text-xs uppercase tracking-widest text-neutral-500">
          For Freelance Creative Directors • Zero Zoom Bots
        </p>
        <h1 className="max-w-4xl text-5xl font-semibold tracking-tight md:text-7xl">
          Turn messy client calls into ironclad creative briefs.
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-neutral-400">
          Drop raw Zoom recordings or voice memos. Get an editorial Creative Brief, aesthetic guardrails, timestamped proof, and scope-creep alerts in 60 seconds.
        </p>
        <div className="mt-10 flex flex-wrap gap-4">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 bg-white px-6 py-3.5 text-sm font-medium text-black hover:bg-neutral-200"
          >
            Test Free (45 Mins Included) <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <section id="pricing" className="mx-auto max-w-6xl border-t border-neutral-900 px-6 py-24">
        <h2 className="mb-12 font-mono text-xs uppercase tracking-widest text-neutral-500">
          Pay-As-You-Go Hour Packs (One-Time, Never Expires)
        </h2>
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
          <div className="border border-neutral-800 p-8">
            <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">Solo Pack</p>
            <div className="mt-3 text-4xl font-semibold">
              $3<span className="text-base font-normal text-neutral-500"> / 5 hrs</span>
            </div>
            <p className="mt-2 text-sm text-neutral-400">For solo creatives handling 1–2 retainers.</p>
            <ul className="my-8 space-y-3 text-sm text-neutral-300">
              <li className="flex gap-2"><Check className="h-4 w-4" /> 5 hours of call audio (never expires)</li>
              <li className="flex gap-2"><Check className="h-4 w-4" /> Structured Creative Briefs + Timestamp Proof</li>
              <li className="flex gap-2"><Check className="h-4 w-4" /> Notion / Markdown Copy & Standard PDF</li>
            </ul>
            <button
              onClick={() => startCheckout("solo")}
              disabled={loadingTier === "solo"}
              className="w-full border border-neutral-700 py-3 text-sm font-medium hover:border-white"
            >
              {loadingTier === "solo" ? "Redirecting to Paystack..." : "Buy Solo Pack — $3"}
            </button>
          </div>

          <div className="border border-white bg-neutral-900/40 p-8">
            <p className="font-mono text-xs uppercase tracking-widest text-white">Studio Pro Pack</p>
            <div className="mt-3 text-4xl font-semibold">
              $12<span className="text-base font-normal text-neutral-500"> / 25 hrs</span>
            </div>
            <p className="mt-2 text-sm text-neutral-400">For working Creative Directors protecting scope and studio polish.</p>
            <ul className="my-8 space-y-3 text-sm text-neutral-200">
              <li className="flex gap-2"><Check className="h-4 w-4" /> 25 hours of call audio (never expires)</li>
              <li className="flex gap-2"><Check className="h-4 w-4" /> White-Label Client PDFs (Your Studio Name)</li>
              <li className="flex gap-2"><Check className="h-4 w-4" /> Full AI Scope-Creep & Contradiction Radar</li>
              <li className="flex gap-2"><Check className="h-4 w-4" /> Brand, Web, Campaign & Motion Templates</li>
            </ul>
            <button
              onClick={() => startCheckout("pro")}
              disabled={loadingTier === "pro"}
              className="w-full bg-white py-3 text-sm font-medium text-black hover:bg-neutral-200"
            >
              {loadingTier === "pro" ? "Redirecting to Paystack..." : "Buy Studio Pro — $12"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}