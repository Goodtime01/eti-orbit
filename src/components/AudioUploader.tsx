"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";
import { UploadCloud, Loader2, AlertCircle } from "lucide-react";

type Discipline = "brand" | "web" | "campaign" | "motion";

async function getMediaDurationMinutes(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const el = document.createElement(file.type.startsWith("video") ? "video" : "audio");
    el.preload = "metadata";
    el.onloadedmetadata = () => { URL.revokeObjectURL(url); resolve(Math.max(1, Math.ceil((el.duration || 300) / 60))); };
    el.onerror = () => { URL.revokeObjectURL(url); resolve(10); };
    el.src = url;
  });
}

export function AudioUploader() {
  const router = useRouter();
  const [discipline, setDiscipline] = useState<Discipline>("brand");
  const [cdNameHint, setCdNameHint] = useState("");
  const [statusText, setStatusText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

  async function handleFile(file: File) {
    setError(null);
    setStatusText("Checking quota...");
    try {
      const estimatedMinutes = await getMediaDurationMinutes(file);
      const presignRes = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, estimatedMinutes, discipline }),
      });
      const presignData = await presignRes.json();
      if (!presignRes.ok) throw new Error(presignData.error || "Upload rejected");

      setStatusText("Uploading audio...");
      const { error: uploadErr } = await supabase.storage
        .from("briefcraft-audio")
        .uploadToSignedUrl(presignData.path, presignData.token, file);
      if (uploadErr) throw new Error(uploadErr.message);

      setStatusText("Starting AI pipeline...");
      await fetch("/api/briefs/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          briefId: presignData.briefId,
          estimatedMinutes: presignData.reservedMinutes,
          cdNameHint: cdNameHint.trim() || undefined,
        }),
      });
      router.push(`/briefs/${presignData.briefId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Upload failed");
      setStatusText(null);
    }
  }

  return (
    <div className="border border-neutral-800 bg-neutral-950 p-8 text-neutral-100">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {(["brand", "web", "campaign", "motion"] as Discipline[]).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDiscipline(d)}
              className={`border px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition ${
                discipline === d ? "border-white bg-white text-black" : "border-neutral-800 text-neutral-400 hover:border-neutral-600"
              }`}
            >
              {d}
            </button>
          ))}
        </div>
        <input
          type="text"
          value={cdNameHint}
          onChange={(e) => setCdNameHint(e.target.value)}
          placeholder="Your name (e.g. Alex — CD)"
          className="border border-neutral-800 bg-neutral-900 px-3 py-1.5 text-xs text-white placeholder:text-neutral-500 focus:border-white focus:outline-none"
        />
      </div>

      <label className="flex cursor-pointer flex-col items-center justify-center border border-dashed border-neutral-700 py-14 transition hover:border-neutral-400">
        {statusText ? (
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="font-mono text-xs uppercase tracking-widest">{statusText}</span>
          </div>
        ) : (
          <>
            <UploadCloud className="mb-3 h-8 w-8 text-neutral-400" />
            <p className="text-sm font-medium">Drop Zoom recording, Voice Memo, or MP4</p>
            <p className="mt-1 font-mono text-xs text-neutral-500">MP3, M4A, WAV, MP4, MOV • Zero Zoom bots</p>
          </>
        )}
        <input
          type="file"
          accept="audio/*,video/*"
          className="hidden"
          disabled={statusText !== null}
          onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
        />
      </label>

      {error && (
        <div className="mt-4 flex items-center gap-2 border border-red-900 bg-red-950/50 p-3 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}