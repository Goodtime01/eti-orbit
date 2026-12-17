import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { paystackRequest, PLAN_CONFIG } from "@/lib/paystack";

export async function POST(req: Request) {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || !user.email) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { tier } = (await req.json()) as { tier: "solo" | "pro" };
  const pack = PLAN_CONFIG[tier];
  if (!pack) return NextResponse.json({ error: "Invalid pack" }, { status: 400 });

  const data = await paystackRequest<{ authorization_url: string }>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: user.email,
      amount: pack.amountSmallestUnit,
      currency: process.env.PAYSTACK_CURRENCY || "NGN",
      callback_url: `${process.env.NEXT_PUBLIC_APP_URL}/dashboard?billing=success`,
      metadata: { user_id: user.id, plan_tier: tier },
    }),
  });
  return NextResponse.json({ checkoutUrl: data.authorization_url });
}