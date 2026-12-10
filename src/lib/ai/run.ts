/**
 * Server-only: every AI request in the portal goes through here.
 *
 * Order of attempts: tools by priority, then the tool's models (best first),
 * then the tool's keys by priority. So a used-up key hands over to the next
 * key with the same model before a weaker model or another tool is tried.
 */
import Anthropic from "@anthropic-ai/sdk";
import { GoogleGenAI, ThinkingLevel, type Part } from "@google/genai";
import OpenAI from "openai";
import { AiError } from "./error";
import { modelsFor, providerOf, type AiTask } from "./providers";
import { liveTools, recordUse, type LiveKey, type LiveTool } from "./store";

export { AiError };

interface Attempt {
  tool: LiveTool;
  key: LiveKey;
  model: string;
  timeout: number;
}
interface RunOptions {
  task: AiTask;
  label?: string;
  /** Give up on one attempt after this long (default 120 s). */
  timeoutMs?: number;
  /** Start no new attempt after this long (default 240 s). */
  budgetMs?: number;
  accepts?: (tool: LiveTool) => boolean;
}

// ── What went wrong ───────────────────────────────────────────────────────

type Fault = "key" | "limit" | "denied" | "busy" | "network" | "model";

/** One line from a provider error (they can be several KB of JSON). */
export function shortError(err: unknown): string {
  const msg = String((err as Error)?.message ?? err);
  try {
    const j = JSON.parse(msg);
    return `${j.error?.code ?? ""} ${j.error?.status ?? ""}: ${String(j.error?.message ?? "").split("\n")[0]}`.trim();
  } catch {
    return msg.split("\n")[0].slice(0, 300);
  }
}

function faultOf(err: unknown): Fault {
  const status = Number((err as { status?: number })?.status) || 0;
  const m = `${(err as Error)?.name ?? ""} ${String((err as Error)?.message ?? err)}`;
  if (status === 401 || /API key not valid|API_KEY_INVALID|invalid x-api-key|incorrect api key|key (was reported as leaked|expired)/i.test(m)) return "key";
  if (status === 429 || status === 402 || /RESOURCE_EXHAUSTED|insufficient_quota|credit balance|quota/i.test(m)) return "limit";
  if (/fetch failed|ENOTFOUND|ECONNREFUSED|ECONNRESET|Connection error/i.test(m)) return "network";
  if (status >= 500 || /timed? ?out|abort|UNAVAILABLE|overloaded|high demand/i.test(m)) return "busy";
  if (status === 403 || status === 404) return "denied"; // this key can't use the model; another account might
  return "model";
}

/** How long to leave a used-up key alone: longer when the day's quota or the credit is gone. */
function restMs(err: unknown): number {
  const m = String((err as Error)?.message ?? "");
  if (/PerDay|per day|insufficient_quota|credit balance|billing/i.test(m) || (err as { status?: number })?.status === 402) return 15 * 60_000;
  const headers = (err as { headers?: { get?: (n: string) => string | null } })?.headers;
  const wait = Number(headers?.get?.("retry-after")) || Number(/retry(?:Delay"?:\s*"?|\s+in\s+)(\d+)/i.exec(m)?.[1]) || 60;
  return Math.min(Math.max(wait, 5), 900) * 1000;
}

/** "key:model" → when it may be tried again. Limits are often per model, so both are part of the name. */
const resting = new Map<string, number>();

// ── The failover loop ─────────────────────────────────────────────────────

export async function runAi<T>(opts: RunOptions, attempt: (a: Attempt) => Promise<T>): Promise<T> {
  const tag = `[ai${opts.label ? ":" + opts.label : ""}]`;
  const started = Date.now();
  const left = () => (opts.budgetMs ?? 240_000) - (Date.now() - started);

  const all = (await liveTools()).filter((t) => t.keys.length);
  if (!all.length) throw new AiError("No AI key is set up. Ask the director to add one in Settings.");
  const tools = all.filter((t) => modelsFor(t, opts.task).length && (!opts.accepts || opts.accepts(t)));
  if (!tools.length) {
    throw new AiError(
      opts.task === "image"
        ? "None of the AI tools in Settings can make pictures. Add a Gemini or ChatGPT key."
        : opts.task === "speech"
          ? "None of the AI tools in Settings can record audio. Add a Gemini key."
          : "None of the AI tools in Settings can do this. Choose a model for the tool, or add a Gemini key.",
    );
  }

  let lastError: unknown = null;
  let lastFault: Fault | null = null;
  // The second pass runs only when every key was resting or refused: better to try than to give up.
  for (const force of [false, true]) {
    if (lastError) break;
    const refused = new Set<string>();
    nextTool: for (const tool of tools) {
      nextModel: for (const model of modelsFor(tool, opts.task)) {
        for (const key of tool.keys) {
          const slot = `${key.id}:${model}`;
          if (refused.has(key.id)) continue;
          if (!force && (key.refused || (resting.get(slot) ?? 0) > Date.now())) continue;
          if (left() < 3_000) break nextTool;
          try {
            const result = await attempt({ tool, key, model, timeout: Math.min(opts.timeoutMs ?? 120_000, left()) });
            resting.delete(slot);
            await recordUse(key.id, { status: "ok" });
            console.info(`${tag} answered by ${tool.name} / ${key.label} / ${model}`);
            return result;
          } catch (err) {
            lastError = err;
            lastFault = faultOf(err);
            const message = shortError(err);
            console.warn(`${tag} ${tool.name} / ${key.label} / ${model} failed (${lastFault}): ${message}`);
            if (lastFault === "key") {
              refused.add(key.id);
              await recordUse(key.id, { status: "invalid", message });
            } else if (lastFault === "limit") {
              resting.set(slot, Date.now() + restMs(err));
              await recordUse(key.id, { status: "limited", message });
            } else if (lastFault === "denied") await recordUse(key.id, { status: "error", message });
            else if (lastFault === "network") continue nextTool;
            else continue nextModel; // the model is busy or can't do it: another key won't help
          }
        }
      }
    }
  }
  throw new AiError(friendly(lastFault, lastError));
}

function friendly(fault: Fault | null, err: unknown): string {
  if (fault === "limit") return "Every AI key has reached its usage limit. Try again later, or ask the director to add a backup key in Settings.";
  if (fault === "key") return "The AI keys were refused. Ask the director to check them in Settings.";
  if (fault === "busy" || fault === "network") return "The AI service is busy or can't be reached right now. Please try again in a minute.";
  return "AI request failed: " + shortError(err);
}

// ── Text ──────────────────────────────────────────────────────────────────

export interface AiFile {
  mimeType: string;
  data: Buffer;
}
export interface TextOptions<T> {
  prompt: string;
  /** Sent before the prompt, e.g. a PDF or a recording. */
  files?: AiFile[];
  /** Ask for a JSON answer. */
  json?: boolean;
  /** JSON schema. Gemini enforces it; other tools get it as an instruction. */
  jsonSchema?: unknown;
  /** Gemini: try plain JSON before the schema (large schemas can be slow). */
  schemaLast?: boolean;
  /** Gemini only; the other providers' current models reject it. */
  temperature?: number;
  /** Less reasoning = faster, for copying and simple marking. */
  thinking?: "low" | "default";
  label?: string;
  timeoutMs?: number;
  budgetMs?: number;
  /** Turns the answer into the result. If it throws, the next model is tried. */
  parse: (text: string) => T;
}

export function generateText<T>(o: TextOptions<T>): Promise<T> {
  const files = o.files ?? [];
  const accepts = (tool: LiveTool) => {
    const p = providerOf(tool.provider);
    return !!p && files.every((f) => f.data.length <= p.maxFileMb * 1024 * 1024 && (f.mimeType.startsWith("audio/") ? p.audio : p.pdf));
  };
  return runAi({ task: "text", label: o.label, timeoutMs: o.timeoutMs, budgetMs: o.budgetMs, accepts }, async (a) => {
    if (a.tool.provider === "google") return googleText(a, o, files);
    const text = a.tool.provider === "anthropic" ? await claudeText(a, o, files) : a.tool.provider === "openai" ? await openaiText(a, o, files) : await compatibleText(a, o);
    if (!text.trim()) throw new Error("Empty response");
    return o.parse(text);
  });
}

/** The schema in words, for tools where we don't enforce it. */
const promptWithSchema = (o: TextOptions<unknown>) =>
  !o.json ? o.prompt : `${o.prompt}\n\nReturn only valid JSON, with no other text.${o.jsonSchema ? `\nThe JSON must follow this schema:\n${JSON.stringify(o.jsonSchema)}` : ""}`;

const google = (a: Attempt) => new GoogleGenAI({ apiKey: a.key.apiKey });
const INLINE_LIMIT = 18 * 1024 * 1024;

async function googleText<T>(a: Attempt, o: TextOptions<T>, files: AiFile[]): Promise<T> {
  const ai = google(a);
  const parts: Part[] = [];
  for (const f of files) {
    if (f.data.length <= INLINE_LIMIT) parts.push({ inlineData: { mimeType: f.mimeType, data: f.data.toString("base64") } });
    else {
      const up = await ai.files.upload({ file: new Blob([new Uint8Array(f.data)], { type: f.mimeType }), config: { mimeType: f.mimeType } });
      parts.push({ fileData: { fileUri: up.uri!, mimeType: f.mimeType } });
    }
  }
  const ask = async (withSchema: boolean) => {
    const res = await ai.models.generateContent({
      model: a.model,
      contents: [{ role: "user", parts: [...parts, { text: o.prompt }] }],
      config: {
        ...(o.json ? { responseMimeType: "application/json" } : {}),
        ...(withSchema ? { responseJsonSchema: o.jsonSchema } : {}),
        ...(o.temperature === undefined ? {} : { temperature: o.temperature }),
        httpOptions: { timeout: a.timeout },
        ...(o.thinking === "low" && /^gemini-[3-9]/.test(a.model) ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    });
    const text = res.text || "";
    if (!text.trim()) throw new Error("Empty response");
    return o.parse(text);
  };
  if (!o.jsonSchema) return ask(false);
  try {
    return await ask(!o.schemaLast);
  } catch (err) {
    // Some models reject a complex schema; any other fault would fail again.
    if (faultOf(err) !== "model") throw err;
    return ask(!!o.schemaLast);
  }
}

// Which Claude models take which settings (older ones the director may pick reject them).
const CLAUDE_EFFORT = /^claude-(fable|mythos|opus-5|opus-4-[5-8]|sonnet-5|sonnet-4-6|haiku-5)/;
const CLAUDE_FALLBACKS = /^claude-(fable-5-[12]|opus-5|sonnet-5-5)/;

async function claudeText(a: Attempt, o: TextOptions<unknown>, files: AiFile[]): Promise<string> {
  const client = new Anthropic({ apiKey: a.key.apiKey, authToken: null, maxRetries: 0, timeout: a.timeout });
  const stream = client.beta.messages.stream(
    {
      model: a.model,
      max_tokens: 64_000,
      ...(CLAUDE_EFFORT.test(a.model) ? { output_config: { effort: o.thinking === "low" ? ("low" as const) : ("medium" as const) } } : {}),
      // If a safety check declines a harmless exam topic, the API retries on a fallback model by itself.
      ...(CLAUDE_FALLBACKS.test(a.model) ? { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const } : {}),
      messages: [
        {
          role: "user",
          content: [
            ...files.map((f) => ({ type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: f.data.toString("base64") } })),
            { type: "text" as const, text: promptWithSchema(o) },
          ],
        },
      ],
    },
    { signal: AbortSignal.timeout(a.timeout) },
  );
  const res = await stream.finalMessage();
  if (res.stop_reason === "refusal") throw new Error("Claude declined this request.");
  if (res.stop_reason === "max_tokens") throw new Error("The answer was too long and was cut off.");
  return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
}

const openai = (a: Attempt) => new OpenAI({ apiKey: a.key.apiKey, baseURL: a.tool.baseUrl || undefined, maxRetries: 0, timeout: a.timeout });

async function openaiText(a: Attempt, o: TextOptions<unknown>, files: AiFile[]): Promise<string> {
  const res = await openai(a).responses.create({
    model: a.model,
    input: [
      {
        role: "user",
        content: [
          ...files.map((f) => ({ type: "input_file" as const, filename: "paper.pdf", file_data: `data:${f.mimeType};base64,${f.data.toString("base64")}` })),
          { type: "input_text" as const, text: promptWithSchema(o) },
        ],
      },
    ],
    ...(o.json ? { text: { format: { type: "json_object" as const } } } : {}),
    store: false,
  });
  if (res.status === "incomplete") throw new Error("The answer was cut off.");
  return res.output_text;
}

/** OpenRouter, Groq, Mistral, DeepSeek, Grok and other services that speak the same format. */
async function compatibleText(a: Attempt, o: TextOptions<unknown>): Promise<string> {
  const res = await openai(a).chat.completions.create({ model: a.model, messages: [{ role: "user", content: promptWithSchema(o) }] });
  if (res.choices?.[0]?.finish_reason === "length") throw new Error("The answer was cut off.");
  return res.choices?.[0]?.message?.content || "";
}

// ── Pictures ──────────────────────────────────────────────────────────────

export function generateImage(prompt: string, label = "image"): Promise<AiFile> {
  return runAi({ task: "image", label, budgetMs: 110_000 }, async (a) => {
    if (a.tool.provider === "google") {
      const res = await google(a).models.generateContent({
        model: a.model,
        contents: prompt,
        config: { responseModalities: ["TEXT", "IMAGE"], httpOptions: { timeout: a.timeout } },
      });
      const d = res.candidates?.flatMap((c) => c.content?.parts ?? []).find((p) => p.inlineData?.mimeType?.startsWith("image/"))?.inlineData;
      if (!d?.data) throw new Error("No image returned");
      return { mimeType: d.mimeType!, data: Buffer.from(d.data, "base64") };
    }
    const res = await openai(a).images.generate({ model: a.model, prompt });
    const b64 = res.data?.[0]?.b64_json;
    if (!b64) throw new Error("No image returned");
    return { mimeType: "image/png", data: Buffer.from(b64, "base64") };
  });
}

// ── Listening audio (Gemini only) ─────────────────────────────────────────

/** Lines may start with "Name:"; two names get two voices. Returns the raw audio and its type. */
export function generateSpeech(transcript: string, style: string): Promise<AiFile> {
  const speakers = Array.from(new Set(Array.from(transcript.matchAll(/^\s*([A-Z][\w .'-]{0,20}):/gm)).map((m) => m[1].trim())));
  const voice = (voiceName: string) => ({ prebuiltVoiceConfig: { voiceName } });
  return runAi({ task: "speech", label: "speech", budgetMs: 110_000 }, async (a) => {
    const res = await google(a).models.generateContent({
      model: a.model,
      contents: [{ role: "user", parts: [{ text: `Read this ${style}:\n\n${transcript}` }] }],
      config: {
        responseModalities: ["AUDIO"],
        httpOptions: { timeout: a.timeout },
        speechConfig:
          speakers.length === 2
            ? { multiSpeakerVoiceConfig: { speakerVoiceConfigs: speakers.map((speaker, i) => ({ speaker, voiceConfig: voice(["Kore", "Puck"][i]) })) } }
            : { voiceConfig: voice("Kore") },
      },
    });
    const d = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
    if (!d?.data) throw new Error("No audio returned");
    return { mimeType: d.mimeType || "", data: Buffer.from(d.data, "base64") };
  });
}

// ── Checking a key (free: it only lists the models) ───────────────────────

export async function listModels(tool: { provider: string; baseUrl: string }, apiKey: string): Promise<string[]> {
  const ids: string[] = [];
  const timeout = 20_000;
  if (tool.provider === "google") {
    for await (const m of await new GoogleGenAI({ apiKey, httpOptions: { timeout } }).models.list()) if (m.name) ids.push(m.name.replace(/^models\//, ""));
  } else if (tool.provider === "anthropic") {
    for await (const m of new Anthropic({ apiKey, authToken: null, maxRetries: 0, timeout }).models.list()) ids.push(m.id);
  } else {
    const baseURL = tool.baseUrl || providerOf(tool.provider)?.baseUrl || undefined;
    for await (const m of new OpenAI({ apiKey, baseURL, maxRetries: 0, timeout }).models.list()) ids.push(m.id);
  }
  return ids.sort();
}

/** Check a key and say what to show for it. */
export async function checkKey(tool: { provider: string; baseUrl: string }, apiKey: string): Promise<{ status: "ok" | "limited" | "invalid" | "error"; message: string; models: string[] }> {
  try {
    return { status: "ok", message: "", models: await listModels(tool, apiKey) };
  } catch (err) {
    const fault = faultOf(err);
    return { status: fault === "key" ? "invalid" : fault === "limit" ? "limited" : "error", message: shortError(err), models: [] };
  }
}
