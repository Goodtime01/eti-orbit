import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createSignedUpload } from "@/lib/r2";

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);

export async function POST(req: Request) {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { filename, estimatedMinutes, discipline } = (await req.json()) as {
    filename: string; estimatedMinutes: number; discipline: "brand" | "web" | "campaign" | "motion";
  };
  const mins = Math.max(1, Math.ceil(estimatedMinutes || 5));

  const { data: allowed, error: rpcErr } = await supabaseAdmin.rpc("reserve_audio_minutes", {
    p_user_id: user.id,
    p_minutes: mins,
  });
  if (rpcErr || !allowed) {
    return NextResponse.json({ error: "Audio quota exceeded. Buy a 5hr ($3) or 25hr ($12) pack." }, { status: 402 });
  }

  const cleanName = filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const r2Key = `uploads/${user.id}/${Date.now()}-${cleanName}`;

  const { data: brief, error: insertErr } = await supabaseAdmin
    .from("briefs")
    .insert({ user_id: user.id, discipline: discipline || "brand", status: "uploading", r2_object_key: r2Key })
    .select("id")
    .single();

  if (insertErr || !brief) {
    await supabaseAdmin.rpc("refund_audio_minutes", { p_user_id: user.id, p_minutes: mins });
    return NextResponse.json({ error: "Could not initialize brief record" }, { status: 500 });
  }

  const signed = await createSignedUpload(r2Key);
  return NextResponse.json({ briefId: brief.id, path: signed.path, token: signed.token, reservedMinutes: mins });
}