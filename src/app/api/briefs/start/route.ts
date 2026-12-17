import { NextResponse, after } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { createReadUrl } from "@/lib/r2";
import { transcribeAudioFromUrl, synthesizeCreativeBrief } from "@/lib/ai/process-meeting";

export const maxDuration = 60;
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

  const { briefId, estimatedMinutes, cdNameHint } = await req.json();
  const { data: brief } = await supabase
    .from("briefs")
    .select("id, r2_object_key, discipline")
    .eq("id", briefId)
    .eq("user_id", user.id)
    .single();

  if (!brief) return NextResponse.json({ error: "Brief not found" }, { status: 404 });
  await supabaseAdmin.from("briefs").update({ status: "transcribing" }).eq("id", brief.id);

  after(async () => {
    try {
      const audioUrl = await createReadUrl(brief.r2_object_key);
      const { durationSeconds, utterances, formattedTranscript } = await transcribeAudioFromUrl(audioUrl);

      const actualMinutes = Math.max(1, Math.ceil(durationSeconds / 60));
      const delta = actualMinutes - (estimatedMinutes || 1);
      if (delta > 0) await supabaseAdmin.rpc("reserve_audio_minutes", { p_user_id: user.id, p_minutes: delta });
      else if (delta < 0) await supabaseAdmin.rpc("refund_audio_minutes", { p_user_id: user.id, p_minutes: Math.abs(delta) });

      await supabaseAdmin
        .from("briefs")
        .update({ status: "synthesizing", duration_seconds: durationSeconds, transcript_json: utterances })
        .eq("id", brief.id);

      const briefJson = await synthesizeCreativeBrief({ formattedTranscript, discipline: brief.discipline, cdNameHint });
      await supabaseAdmin
        .from("briefs")
        .update({ status: "ready", title: briefJson.projectTitle, brief_json: briefJson })
        .eq("id", brief.id);
    } catch (err: unknown) {
      await supabaseAdmin.rpc("refund_audio_minutes", { p_user_id: user.id, p_minutes: estimatedMinutes || 1 });
      await supabaseAdmin
        .from("briefs")
        .update({ status: "failed", error_message: err instanceof Error ? err.message : "Processing error" })
        .eq("id", brief.id);
    }
  });

  return NextResponse.json({ queued: true });
}