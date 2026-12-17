import { NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { createReadUrl } from "@/lib/r2";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [{ data: brief }, { data: sub }] = await Promise.all([
    supabase.from("briefs").select("*").eq("id", id).eq("user_id", user.id).single(),
    supabase.from("subscriptions").select("plan_tier").eq("user_id", user.id).single(),
  ]);
  if (!brief) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const audioUrl = brief.r2_object_key ? await createReadUrl(brief.r2_object_key) : null;
  return NextResponse.json({ brief, audioUrl, planTier: sub?.plan_tier ?? "free" });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const updates: Record<string, unknown> = {};
  if (body.brief_json) updates.brief_json = body.brief_json;
  if (body.title) updates.title = body.title;
  if (typeof body.is_public === "boolean") updates.is_public = body.is_public;
  if (body.studio_branding) updates.studio_branding = body.studio_branding;

  const { error } = await supabase.from("briefs").update(updates).eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ saved: true });
}