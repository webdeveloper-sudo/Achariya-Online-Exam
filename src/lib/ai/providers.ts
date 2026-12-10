/** The AI tools the director can add. Safe to import in the browser. */

export type AiTask = "text" | "image" | "speech";
export type ProviderId = "google" | "anthropic" | "openai" | "openrouter" | "groq" | "mistral" | "deepseek" | "xai" | "custom";

export interface Provider {
  id: ProviderId;
  name: string;
  /** Where to create a key. */
  keyUrl?: string;
  /** Address of services that speak the OpenAI format. */
  baseUrl?: string;
  /** Models used when the director has not chosen any. A task that is absent is not offered. */
  models: Partial<Record<AiTask, string[]>>;
  /** Can read a question paper PDF / listen to a recording. */
  pdf: boolean;
  audio: boolean;
  /** Largest file it accepts, in MB. */
  maxFileMb: number;
}

const compatible = (id: ProviderId, name: string, baseUrl?: string, keyUrl?: string): Provider => ({ id, name, baseUrl, keyUrl, models: { text: [] }, pdf: false, audio: false, maxFileMb: 0 });

export const PROVIDERS: Provider[] = [
  {
    id: "google",
    name: "Google Gemini",
    keyUrl: "https://aistudio.google.com/apikey",
    models: {
      text: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-flash-latest", "gemini-3.5-flash-lite"],
      image: ["gemini-3.1-flash-image", "gemini-3-pro-image", "gemini-3.1-flash-lite-image"],
      speech: ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"],
    },
    pdf: true,
    audio: true,
    maxFileMb: 100,
  },
  {
    id: "anthropic",
    name: "Claude (Anthropic)",
    keyUrl: "https://platform.claude.com/settings/keys",
    models: { text: ["claude-opus-5-5"] },
    pdf: true,
    audio: false,
    maxFileMb: 22,
  },
  {
    id: "openai",
    name: "ChatGPT (OpenAI)",
    keyUrl: "https://platform.openai.com/api-keys",
    models: { text: ["gpt-6.2-sol", "gpt-6-luna"], image: ["gpt-image-2.6-flare", "gpt-image-2.5-flare"] },
    pdf: true,
    audio: false,
    maxFileMb: 30,
  },
  compatible("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", "https://openrouter.ai/keys"),
  compatible("groq", "Groq", "https://api.groq.com/openai/v1", "https://console.groq.com/keys"),
  compatible("mistral", "Mistral", "https://api.mistral.ai/v1", "https://console.mistral.ai/api-keys"),
  compatible("deepseek", "DeepSeek", "https://api.deepseek.com", "https://platform.deepseek.com/api_keys"),
  compatible("xai", "Grok (xAI)", "https://api.x.ai/v1", "https://console.x.ai"),
  compatible("custom", "Other (OpenAI-compatible)"),
];

export const providerOf = (id: string): Provider | undefined => PROVIDERS.find((p) => p.id === id);

export const TASKS: { id: AiTask; label: string; help: string }[] = [
  { id: "text", label: "Questions and marking", help: "Writes questions, reads PDFs and marks written answers" },
  { id: "image", label: "Pictures", help: "Draws diagrams and picture questions" },
  { id: "speech", label: "Listening audio", help: "Turns a listening script into a recording" },
];

export interface ToolModels {
  provider: string;
  textModels: string[];
  imageModels: string[];
  speechModels: string[];
}

/** Models to try for a task, best first. Empty when the tool can't do it. */
export function modelsFor(tool: ToolModels, task: AiTask): string[] {
  const defaults = providerOf(tool.provider)?.models[task];
  if (!defaults) return [];
  const chosen = { text: tool.textModels, image: tool.imageModels, speech: tool.speechModels }[task];
  return chosen.length ? chosen : defaults;
}
