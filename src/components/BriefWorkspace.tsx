"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { pdf } from "@react-pdf/renderer";
import { AlertTriangle, Check, Copy, Download, Loader2, Play } from "lucide-react";
import type { CreativeBrief, Utterance } from "@/lib/ai/process-meeting";
import { BriefPdfDocument } from "./BriefPdfDocument";

function fmt(sec: number) {
  return `${Math.floor(sec / 60).toString().padStart(2, "0")}:${Math.floor(sec % 60).toString().padStart(2, "0")}`;
}

export function BriefWorkspace({ briefId }: { briefId: string }) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [status, setStatus] = useState("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [brief, setBrief] = useState<CreativeBrief | null>(null);
  const [transcript, setTranscript] = useState<Utterance[]>([]);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [planTier, setPlanTier] = useState("free");
  const [studioName, setStudioName] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      const res = await fetch(`/api/briefs/${briefId}`);
      if (!res.ok) return;
      const data = await res.json();
      if (!active) return;
      setStatus(data.brief.status);
      setErrorMessage(data.brief.error_message || null);
      setPlanTier(data.planTier);
      setAudioUrl(data.audioUrl);
      if (data.brief.brief_json) setBrief(data.brief.brief_json);
      if (data.brief.transcript_json) setTranscript(data.brief.transcript_json);
      if (["uploading", "queued", "transcribing", "synthesizing"].includes(data.brief.status)) setTimeout(load, 3000);
    }
    load();
    return () => { active = false; };
  }, [briefId]);

  function seekTo(sec: number) {
    if (!audioRef.current) return;
    audioRef.current.currentTime = sec;
    audioRef.current.play();
  }

  async function saveEdits(updated: CreativeBrief) {
    setBrief(updated);
    await fetch(`/api/briefs/${briefId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ brief_json: updated, title: updated.projectTitle }),
    });
  }

  async function downloadPdf() {
    if (!brief) return;
    const blob = await pdf(<BriefPdfDocument brief={brief} planTier={planTier} studioName={studioName} />).toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${brief.projectTitle.toLowerCase().replace(/\s+/g, "-")}-brief.pdf`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function copyMarkdown() {
    if (!brief) return;
    const md = [
      `# ${brief.projectTitle}`,
      `\n## Summary\n${brief.executiveSummary}`,
      `\n## Mood & Guardrails\n${brief.aestheticAndTone.moodKeywords.join(", ")}\n${brief.aestheticAndTone.visualAndVerbalGuardrails.map((g) => `- ${g}`).join("\n")}`,
      `\n## Deliverables\n${brief.deliverables.map((d) => `- **${d.item}**: ${d.specsOrNotes}`).join("\n")}`,
      `\n## Client Owes Studio\n${brief.actionItems.clientOwesStudio.map((t) => `- [ ] ${t.task} (${t.deadline})`).join("\n")}`,
      `\n## Studio Owes Client\n${brief.actionItems.studioOwesClient.map((t) => `- [ ] ${t.task} (${t.deadline})`).join("\n")}`,
    ].join("\n");
    navigator.clipboard.writeText(md);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (status === "failed") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-950 px-6 text-center text-white">
        <p className="font-mono text-xs uppercase tracking-widest text-red-400">Processing Failed</p>
        <p className="mt-2 max-w-md text-sm text-neutral-300">{errorMessage || "Unknown error occurred."}</p>
        <Link href="/dashboard" className="mt-6 border border-neutral-700 px-4 py-2 text-xs hover:border-white">← Back to Dashboard</Link>
      </div>
    );
  }

  if (!brief) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-neutral-950 text-white">
        <Loader2 className="mb-4 h-7 w-7 animate-spin" />
        <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">{`Pipeline Status: ${status}...`}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-neutral-800 bg-neutral-950/90 px-6 py-3 backdrop-blur">
        <div className="flex items-center gap-4">
          <Link href="/dashboard" className="font-mono text-xs text-neutral-500 hover:text-white">← Studio</Link>
          <input value={brief.projectTitle} onChange={(e) => saveEdits({ ...brief, projectTitle: e.target.value })} className="bg-transparent text-lg font-semibold tracking-tight focus:outline-none" />
        </div>
        <div className="flex items-center gap-3">
          {planTier === "pro" && (
            <input placeholder="White-label Studio Name" value={studioName} onChange={(e) => setStudioName(e.target.value)} className="border border-neutral-800 bg-neutral-900 px-2.5 py-1.5 text-xs focus:border-white focus:outline-none" />
          )}
          <button onClick={copyMarkdown} className="flex items-center gap-1.5 border border-neutral-800 px-3 py-1.5 text-xs hover:border-neutral-600">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy Notion/MD"}
          </button>
          <button onClick={downloadPdf} className="flex items-center gap-1.5 bg-white px-3.5 py-1.5 text-xs font-medium text-black hover:bg-neutral-200">
            <Download className="h-3.5 w-3.5" /> Export Brief PDF
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12">
        <main className="space-y-8 border-r border-neutral-800 p-8 lg:col-span-7">
          <section>
            <h2 className="mb-2 font-mono text-xs uppercase tracking-widest text-neutral-500">01 / Executive Tension</h2>
            <textarea rows={3} value={brief.executiveSummary} onChange={(e) => saveEdits({ ...brief, executiveSummary: e.target.value })} className="w-full resize-none border border-neutral-800 bg-neutral-900/50 p-3 text-sm leading-relaxed focus:border-neutral-600 focus:outline-none" />
          </section>
          <section>
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-neutral-500">02 / Aesthetic Guardrails & References</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {brief.aestheticAndTone.moodKeywords.map((kw, i) => <span key={i} className="border border-neutral-700 px-2.5 py-1 text-xs">{kw}</span>)}
            </div>
            <ul className="space-y-2 text-sm text-neutral-300">
              {brief.aestheticAndTone.referencesMentioned.map((r, i) => (
                <li key={i} className="flex items-start justify-between gap-4 border-b border-neutral-900 pb-2">
                  <span><strong className="text-white">{`${r.reference}: `}</strong>{r.context}</span>
                  <button onClick={() => seekTo(r.timestampSec)} className="shrink-0 font-mono text-xs text-neutral-400 hover:text-white">{`[${fmt(r.timestampSec)}]`}</button>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="mb-3 font-mono text-xs uppercase tracking-widest text-neutral-500">03 / Deliverables & Constraints</h2>
            <ul className="space-y-2 text-sm text-neutral-300">
              {brief.deliverables.map((d, i) => (
                <li key={i} className="flex items-start justify-between gap-4 border-b border-neutral-900 pb-2">
                  <span><strong className="text-white">{`${d.item}: `}</strong>{d.specsOrNotes}</span>
                  <button onClick={() => seekTo(d.timestampSec)} className="shrink-0 font-mono text-xs text-neutral-400 hover:text-white">{`[${fmt(d.timestampSec)}]`}</button>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-neutral-400">{`Timeline: ${brief.timelineAndBudget.targetLaunchOrMilestones} • Budget: ${brief.timelineAndBudget.budgetSignals}`}</p>
          </section>
          {brief.scopeCreepAlerts.length > 0 && (
            <section>
              <h2 className="mb-3 flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-amber-400"><AlertTriangle className="h-3.5 w-3.5" /> 04 / Scope Creep & Ambiguity Radar</h2>
              <div className="space-y-3">
                {brief.scopeCreepAlerts.map((a, i) => (
                  <div key={i} className="border-l-2 border-amber-500 bg-amber-950/20 p-4 text-sm">
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-semibold text-amber-200">{a.issue}</span>
                      <button onClick={() => seekTo(a.timestampSec)} className="flex items-center gap-1 font-mono text-xs text-amber-400 hover:underline"><Play className="h-3 w-3" /> {fmt(a.timestampSec)}</button>
                    </div>
                    <p className="italic text-neutral-400">{`"${a.verbatimQuote}"`}</p>
                    <p className="mt-2 text-xs text-neutral-200">{`→ ${a.recommendedCDAction}`}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
          <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="border border-neutral-800 p-4">
              <h3 className="mb-3 font-mono text-xs uppercase tracking-widest text-neutral-400">Client Owes Studio</h3>
              <ul className="space-y-2 text-sm">{brief.actionItems.clientOwesStudio.map((t, i) => <li key={i} className="text-neutral-300">{`□ ${t.task} `}<span className="text-xs text-neutral-500">{`(${t.deadline})`}</span></li>)}</ul>
            </div>
            <div className="border border-neutral-800 p-4">
              <h3 className="mb-3 font-mono text-xs uppercase tracking-widest text-neutral-400">Studio Owes Client</h3>
              <ul className="space-y-2 text-sm">{brief.actionItems.studioOwesClient.map((t, i) => <li key={i} className="text-neutral-300">{`□ ${t.task} `}<span className="text-xs text-neutral-500">{`(${t.deadline})`}</span></li>)}</ul>
            </div>
          </section>
        </main>
        <aside className="flex h-[calc(100vh-57px)] flex-col lg:sticky lg:top-[57px] lg:col-span-5">
          {audioUrl && <div className="border-b border-neutral-800 bg-neutral-900/60 p-4"><audio ref={audioRef} controls src={audioUrl} className="w-full" /></div>}
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            <h3 className="font-mono text-xs uppercase tracking-widest text-neutral-500">Verbatim Call Transcript (Click timestamp to verify)</h3>
            {transcript.map((u, i) => (
              <div key={i} className="group text-sm">
                <button onClick={() => seekTo(u.start)} className="mr-2 font-mono text-xs text-neutral-500 group-hover:text-white">{`[${fmt(u.start)}] Speaker ${u.speaker}:`}</button>
                <span className="text-neutral-300">{u.text}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}