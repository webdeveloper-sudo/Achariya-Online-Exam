/**
 * Gemini helpers for the paper builder: structured JSON generation (with
 * model fallback), PDF/audio input, and text-to-speech for listening clips.
 *
 * Model lists can be overridden without a code change:
 *   GEMINI_TEXT_MODELS="gemini-3.8-flash,gemini-2.5-flash"
 *   GEMINI_TTS_MODELS="gemini-3.8-flash-tts"
 */
import { GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";

const list = (env: string | undefined, fallback: string[]) =>
  env ? env.split(",").map((s) => s.trim()).filter(Boolean) : fallback;

export const TEXT_MODELS = list(process.env.GEMINI_TEXT_MODELS, [
  "gemini-3.8-flash",
  "gemini-flash-latest",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
]);

export const TTS_MODELS = list(process.env.GEMINI_TTS_MODELS, [
  "gemini-3.8-flash-tts",
  "gemini-2.5-flash-preview-tts",
  "gemini-2.5-pro-preview-tts",
]);

let client: GoogleGenAI | null = null;
export function ai(): GoogleGenAI {
  const apiKey = process.env.GOOGLE_AI_API_KEY;
  if (!apiKey) throw new Error("Google AI API key is not configured on the server.");
  if (!client) client = new GoogleGenAI({ apiKey });
  return client;
}

/** Strip code fences / leading prose and parse the first JSON value. */
export function parseLooseJSON(text: string): unknown {
  let t = text.replace(/```json/gi, "").replace(/```/g, "").trim();
  try {
    return JSON.parse(t);
  } catch {
    const start = Math.min(...["{", "["].map((c) => (t.indexOf(c) === -1 ? Infinity : t.indexOf(c))));
    const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (start === Infinity || end <= start) throw new Error("AI response was not JSON.");
    t = t.slice(start, end + 1);
    return JSON.parse(t);
  }
}

interface GenerateJSONOptions {
  prompt: string;
  /** Extra parts sent before the prompt, e.g. a PDF or an audio file. */
  parts?: Part[];
  /** JSON schema for constrained output. Falls back to free JSON if rejected. */
  jsonSchema?: unknown;
  models?: string[];
  temperature?: number;
  label?: string;
  /** Give up on one model after this long and try the next (default 150 s). */
  timeoutMs?: number;
  /** Less reasoning = faster; transcription-like tasks (PDF extraction) need little. */
  thinking?: "low" | "default";
  /** Try plain JSON before schema-constrained output (large schemas can be slow to decode). */
  schemaLast?: boolean;
}

export async function generateJSON<T = unknown>(opts: GenerateJSONOptions): Promise<T> {
  const models = opts.models || TEXT_MODELS;
  const contents = [{ role: "user", parts: [...(opts.parts || []), { text: opts.prompt }] }];
  let lastError: unknown = null;

  for (const model of models) {
    // Try with the schema first, then without (some models reject complex schemas).
    const attempts = !opts.jsonSchema ? [false] : opts.schemaLast ? [false, true] : [true, false];
    for (const withSchema of attempts) {
      try {
        const res = await ai().models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: "application/json",
            ...(withSchema ? { responseJsonSchema: opts.jsonSchema } : {}),
            temperature: opts.temperature ?? 0.4,
            httpOptions: { timeout: opts.timeoutMs ?? 150_000 },
            ...(opts.thinking === "low" && /^gemini-[3-9]/.test(model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
          },
        });
        const text = res.text || "";
        if (!text.trim()) throw new Error("Empty response");
        const json = dropNulls(parseLooseJSON(text)) as T;
        console.info(`[paper-ai${opts.label ? ":" + opts.label : ""}] answered by ${model}${withSchema ? " (schema)" : ""}`);
        return json;
      } catch (err: any) {
        lastError = err;
        console.warn(`[paper-ai${opts.label ? ":" + opts.label : ""}] ${model}${withSchema ? " (schema)" : ""} failed: ${shortError(err)}`);
        // Model missing / not allowed / out of quota / overloaded → its no-schema retry would fail too.
        if (/not found|404|permission|403|429|quota|RESOURCE_EXHAUSTED|503|UNAVAILABLE|overloaded|high demand|timed? ?out|abort|fetch failed/i.test(String(err?.message))) break;
      }
    }
  }
  throw new Error(friendlyAiError(lastError));
}

/** Models write null for "not applicable"; the paper schema expects the field to be absent. */
export function dropNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.filter((v) => v !== null).map(dropNulls);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (v !== null) out[k] = dropNulls(v);
    return out;
  }
  return value;
}

/** One line from a Gemini error (they can be several KB of JSON). */
export function shortError(err: unknown): string {
  const msg = String((err as any)?.message ?? err);
  try {
    const j = JSON.parse(msg);
    return `${j.error?.code ?? ""} ${j.error?.status ?? ""}: ${String(j.error?.message ?? "").split("\n")[0]}`.trim();
  } catch {
    return msg.split("\n")[0].slice(0, 300);
  }
}

/** Message the author can act on when every model failed. */
export function friendlyAiError(err: unknown): string {
  const m = shortError(err);
  if (/429|quota|RESOURCE_EXHAUSTED/i.test(m)) return "The AI usage limit for this API key has been reached. Try again later or use a key with a higher limit.";
  if (/503|UNAVAILABLE|high demand|overloaded/i.test(m)) return "The AI service is busy right now. Please try again in a minute.";
  return "AI request failed: " + m;
}

// ── Text to speech ────────────────────────────────────────────────────────

/** Gemini TTS returns raw 16-bit PCM; wrap it in a WAV header so browsers can play it. */
function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1, bits = 16): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * channels * bits) / 8;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE((channels * bits) / 8, 32);
  header.writeUInt16LE(bits, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

/**
 * Speak a listening transcript. Lines may start with "Name:" to use two voices.
 * Returns a WAV buffer.
 */
export async function textToSpeech(transcript: string, style = "clearly, at a natural pace, for a listening test"): Promise<Buffer> {
  const speakers = Array.from(new Set(Array.from(transcript.matchAll(/^\s*([A-Z][\w .'-]{0,20}):/gm)).map((m) => m[1].trim())));
  const multi = speakers.length === 2;
  const voices = ["Kore", "Puck"];
  let lastError: unknown = null;

  for (const model of TTS_MODELS) {
    try {
      const res = await ai().models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: `Read this ${style}:\n\n${transcript}` }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: multi
            ? {
                multiSpeakerVoiceConfig: {
                  speakerVoiceConfigs: speakers.map((speaker, i) => ({
                    speaker,
                    voiceConfig: { prebuiltVoiceConfig: { voiceName: voices[i] } },
                  })),
                },
              }
            : { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } },
        },
      });
      const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
      if (!part?.inlineData?.data) throw new Error("No audio returned");
      const mime = part.inlineData.mimeType || "";
      const raw = Buffer.from(part.inlineData.data, "base64");
      if (/wav|mpeg|mp3|ogg/i.test(mime)) return raw;
      const rate = Number(/rate=(\d+)/.exec(mime)?.[1] || 24000);
      return pcmToWav(raw, rate);
    } catch (err: any) {
      lastError = err;
      console.warn(`[paper-tts] ${model} failed: ${err?.message}`);
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Text-to-speech failed.");
}
