/**
 * AI helpers for the paper builder: JSON answers and listening audio. Which
 * tool, key and model is used is decided in src/lib/ai/run.ts.
 */
import { generateSpeech, generateText, type TextOptions } from "@/lib/ai/run";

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

/** Ask for JSON. An answer that is not JSON makes the next model try. */
export function generateJSON<T = unknown>(opts: Omit<TextOptions<T>, "parse" | "json">): Promise<T> {
  return generateText<T>({ ...opts, json: true, temperature: opts.temperature ?? 0.4, parse: (text) => dropNulls(parseLooseJSON(text)) as T });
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

/** Speak a listening transcript. Lines may start with "Name:" to use two voices. Returns an audio file. */
export async function textToSpeech(transcript: string, style = "clearly, at a natural pace, for a listening test"): Promise<Buffer> {
  const { mimeType, data } = await generateSpeech(transcript, style);
  if (/wav|mpeg|mp3|ogg/i.test(mimeType)) return data;
  return pcmToWav(data, Number(/rate=(\d+)/.exec(mimeType)?.[1] || 24000));
}
