import { createClient as createDeepgram } from "@deepgram/sdk";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const deepgram = createDeepgram(process.env.DEEPGRAM_API_KEY!);

export const CreativeBriefSchema = z.object({
  projectTitle: z.string(),
  executiveSummary: z.string(),
  objectives: z.array(z.string()),
  targetAudience: z.object({ primaryPersona: z.string(), psychographicsAndPain: z.string() }),
  aestheticAndTone: z.object({
    moodKeywords: z.array(z.string()),
    visualAndVerbalGuardrails: z.array(z.string()),
    referencesMentioned: z.array(z.object({ reference: z.string(), context: z.string(), timestampSec: z.number() })),
  }),
  deliverables: z.array(z.object({ item: z.string(), specsOrNotes: z.string(), timestampSec: z.number() })),
  timelineAndBudget: z.object({
    targetLaunchOrMilestones: z.string(),
    budgetSignals: z.string(),
    hardConstraints: z.array(z.string()),
  }),
  scopeCreepAlerts: z.array(
    z.object({
      severity: z.enum(["high", "medium", "low"]),
      issue: z.string(),
      verbatimQuote: z.string(),
      recommendedCDAction: z.string(),
      timestampSec: z.number(),
    })
  ),
  actionItems: z.object({
    clientOwesStudio: z.array(z.object({ task: z.string(), owner: z.string(), deadline: z.string() })),
    studioOwesClient: z.array(z.object({ task: z.string(), owner: z.string(), deadline: z.string() })),
  }),
});

export type CreativeBrief = z.infer<typeof CreativeBriefSchema>;
export interface Utterance { speaker: number; start: number; end: number; text: string; }

const fmt = (sec: number) => `${Math.floor(sec / 60).toString().padStart(2, "0")}:${Math.floor(sec % 60).toString().padStart(2, "0")}`;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export async function transcribeAudioFromUrl(presignedUrl: string) {
  const { result, error } = await deepgram.listen.prerecorded.transcribeUrl(
    { url: presignedUrl },
    { model: "nova-3", smart_format: true, diarize: true, utterances: true, punctuate: true }
  );
  if (error || !result) throw new Error(`Deepgram failed: ${error?.message ?? "Unknown error"}`);

  const durationSeconds = Math.ceil(result.metadata?.duration ?? 0);
  const utterances: Utterance[] = (result.results?.utterances ?? []).map((u) => ({
    speaker: u.speaker ?? 0,
    start: Math.floor(u.start),
    end: Math.ceil(u.end),
    text: u.transcript.trim(),
  }));
  const formattedTranscript = utterances.map((u) => `[${fmt(u.start)} | ${u.start}s] Speaker ${u.speaker}: ${u.text}`).join("\n");
  return { durationSeconds, utterances, formattedTranscript };
}

export async function synthesizeCreativeBrief(params: {
  formattedTranscript: string;
  discipline: "brand" | "web" | "campaign" | "motion";
  cdNameHint?: string;
}): Promise<CreativeBrief> {
  const schema = z.toJSONSchema(CreativeBriefSchema);
  const errors: string[] = [];
  const systemPrompt = `You are a Principal Creative Strategist assisting a freelance Creative Director (${params.cdNameHint || "the CD"}).
Analyze the transcript for discipline "${params.discipline.toUpperCase()}" and return ONLY valid JSON matching this schema:
${JSON.stringify(schema)}
RULES: Capture exact aesthetic cues & brand references. Include exact integer "timestampSec" from "[MM:SS | 123s]". Flag vague asks/add-ons in "scopeCreepAlerts". Split Client Owes Studio vs Studio Owes Client.`;

  if (process.env.GROQ_API_KEY) {
    try {
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: systemPrompt }, { role: "user", content: `Transcript:\n\n${params.formattedTranscript}` }],
        }),
      });
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content;
      if (res.ok && text) return CreativeBriefSchema.parse(JSON.parse(text));
      errors.push(`groq: ${data.error?.message || res.statusText}`);
    } catch (e) { errors.push(`groq: ${errMsg(e)}`); }
  }

  if (process.env.GEMINI_API_KEY) {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY, httpOptions: { timeout: 15000 } });
    for (const model of ["gemini-3.5-flash-lite", "gemini-3.8-flash"]) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: `Transcript:\n\n${params.formattedTranscript}`,
          config: { systemInstruction: systemPrompt, responseMimeType: "application/json", responseJsonSchema: schema },
        });
        if (res.text) return CreativeBriefSchema.parse(JSON.parse(res.text));
        errors.push(`${model}: empty response`);
      } catch (e) { errors.push(`${model}: ${errMsg(e)}`); }
    }
  }

  if (process.env.OPENAI_API_KEY) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          response_format: { type: "json_object" },
          messages: [{ role: "system", content: systemPrompt }, { role: "user", content: `Transcript:\n\n${params.formattedTranscript}` }],
        }),
      });
      const data = await res.json();
      const text = data.choices?.[0]?.message?.content;
      if (res.ok && text) return CreativeBriefSchema.parse(JSON.parse(text));
      errors.push(`openai: ${data.error?.message || res.statusText}`);
    } catch (e) { errors.push(`openai: ${errMsg(e)}`); }
  }

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: AbortSignal.timeout(15000),
        headers: { "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-5-5",
          max_tokens: 8192,
          system: systemPrompt,
          messages: [{ role: "user", content: `Transcript:\n\n${params.formattedTranscript}` }],
        }),
      });
      const data = await res.json();
      const text = data.content?.[0]?.text;
      if (res.ok && text) return CreativeBriefSchema.parse(JSON.parse(text.replace(/^```json\s*|\s*```$/g, "").trim()));
      errors.push(`anthropic: ${data.error?.message || res.statusText}`);
    } catch (e) { errors.push(`anthropic: ${errMsg(e)}`); }
  }

  throw new Error(`All AI providers failed — ${errors.join(" | ") || "No AI keys configured"}`);
}