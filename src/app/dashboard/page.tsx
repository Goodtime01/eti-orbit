import { redirect } from "next/navigation";
import Link from "next/link";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { AudioUploader } from "@/components/AudioUploader";

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll: () => cookieStore.getAll() } }
  );
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: sub }, { data: briefs }] = await Promise.all([
    supabase.from("subscriptions").select("*").eq("user_id", user.id).single(),
    supabase.from("briefs").select("id, title, status, discipline, created_at").order("created_at", { ascending: false }),
  ]);
  const used = sub?.minutes_used ?? 0;
  const quota = sub?.minutes_quota ?? 45;

  return (
    <div className="min-h-screen bg-neutral-950 px-6 py-10 text-neutral-100">
      <div className="mx-auto max-w-4xl space-y-10">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 pb-6">
          <div>
            <Link href="/" className="font-mono text-xs uppercase tracking-widest text-neutral-500">
              Eti’s Orbit Studio
            </Link>
            <h1 className="mt-1 text-2xl font-semibold">{user.email}</h1>
          </div>
          <div className="flex items-center gap-4 font-mono text-xs">
            <span className="border border-neutral-800 px-3 py-1.5 uppercase">
              {`Plan: ${sub?.plan_tier ?? "free"} (${used}/${quota} mins)`}
            </span>
            <Link href="/#pricing" className="bg-white px-3 py-1.5 text-black">
              Buy Hours
            </Link>
          </div>
        </header>
        <AudioUploader />
        <section>
          <h2 className="mb-4 font-mono text-xs uppercase tracking-widest text-neutral-500">
            Recent Client Briefs
          </h2>
          {!briefs?.length ? (
            <p className="text-sm text-neutral-500">No briefs yet. Drop an audio file above to test.</p>
          ) : (
            <div className="divide-y divide-neutral-900 border border-neutral-800">
              {briefs.map((b) => (
                <Link
                  key={b.id}
                  href={`/briefs/${b.id}`}
                  className="flex items-center justify-between px-4 py-3.5 hover:bg-neutral-900/50"
                >
                  <div>
                    <p className="text-sm font-medium">{b.title}</p>
                    <p className="font-mono text-xs uppercase text-neutral-500">{b.discipline}</p>
                  </div>
                  <span className="font-mono text-xs uppercase text-neutral-400">{b.status}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}