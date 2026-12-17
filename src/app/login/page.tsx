"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (isSignUp) {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) {
        setMsg(error.message);
        return;
      }
      if (!data.session) {
        setMsg("Account created! Check your email to confirm, then sign in.");
        return;
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        setMsg(error.message);
        return;
      }
    }
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-950 px-4 text-neutral-100">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 border border-neutral-800 p-8">
        <h1 className="font-mono text-sm uppercase tracking-widest">
          {isSignUp ? "Create Studio Account" : "Sign In to Eti’s Orbit"}
        </h1>
        <input
          type="email"
          required
          placeholder="you@studio.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm focus:border-white focus:outline-none"
        />
        <input
          type="password"
          required
          minLength={6}
          placeholder="Password (min 6 chars)"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm focus:border-white focus:outline-none"
        />
        {msg && <p className="text-xs text-amber-300">{msg}</p>}
        <button type="submit" className="w-full bg-white py-2.5 text-sm font-medium text-black hover:bg-neutral-200">
          {isSignUp ? "Create Account" : "Sign In"}
        </button>
        <button
          type="button"
          onClick={() => setIsSignUp(!isSignUp)}
          className="w-full text-center text-xs text-neutral-400 hover:text-white"
        >
          {isSignUp ? "Already have an account? Sign in" : "New here? Create free account"}
        </button>
      </form>
    </div>
  );
}