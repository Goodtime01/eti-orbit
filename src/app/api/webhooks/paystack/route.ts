import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { verifyPaystackSignature, PLAN_CONFIG } from "@/lib/paystack";

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function POST(req: Request) {
  const rawBody = await req.text();
  if (!verifyPaystackSignature(rawBody, req.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const payload = JSON.parse(rawBody);
  const event: string = payload.event;
  const data = payload.data;
  const { error: dupError } = await supabaseAdmin
    .from("webhook_events")
    .insert({ event_id: `${event}_${data?.id ?? data?.reference}`, event_type: event });

  if (dupError?.code === "23505") return NextResponse.json({ received: true, duplicate: true });

  try {
    if (event === "charge.success") {
      const tier = data.metadata?.plan_tier as "solo" | "pro" | undefined;
      const userId = data.metadata?.user_id as string | undefined;
      const customerEmail = data.customer?.email as string | undefined;

      if (tier === "solo" || tier === "pro") {
        const addedMinutes = PLAN_CONFIG[tier].minutesToAdd;
        const query = userId
          ? supabaseAdmin.from("subscriptions").select("user_id, minutes_quota, plan_tier").eq("user_id", userId).single()
          : supabaseAdmin.from("subscriptions").select("user_id, minutes_quota, plan_tier").eq("email", customerEmail).single();
        const { data: existing } = await query;

        if (existing) {
          const newTier = existing.plan_tier === "pro" || tier === "pro" ? "pro" : "solo";
          await supabaseAdmin
            .from("subscriptions")
            .update({
              plan_tier: newTier,
              status: "active",
              minutes_quota: (existing.minutes_quota || 0) + addedMinutes,
              paystack_customer_code: data.customer?.customer_code,
              updated_at: new Date().toISOString(),
            })
            .eq("user_id", existing.user_id);
        }
      }
    }
    return NextResponse.json({ received: true });
  } catch (err) {
    console.error("Paystack webhook error:", err);
    return NextResponse.json({ error: "Webhook failed" }, { status: 500 });
  }
}