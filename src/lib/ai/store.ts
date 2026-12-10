/** Server-only: the AI tools and keys to use, in the director's order. */
import { prisma } from "@/lib/db";
import { providerOf, type ToolModels } from "./providers";
import { decryptSecret } from "./secret";

export interface LiveKey {
  /** "env" for GOOGLE_AI_API_KEY from the server's .env file. */
  id: string;
  label: string;
  apiKey: string;
  /** Refused by the provider less than an hour ago. */
  refused: boolean;
}
export interface LiveTool extends ToolModels {
  id: string;
  name: string;
  baseUrl: string;
  keys: LiveKey[];
}

export const isMissingTable = (e: unknown) => (e as { code?: string })?.code === "P2021";
const list = (v?: string) => (v || "").split(",").map((s) => s.trim()).filter(Boolean);
const HOUR = 3_600_000;

/**
 * Enabled tools with their usable keys. The key in .env (GOOGLE_AI_API_KEY)
 * stays as the very last Gemini backup, so the portal works before any key is
 * added and while the tables do not exist yet.
 */
export async function liveTools(): Promise<LiveTool[]> {
  let rows: Awaited<ReturnType<typeof readRows>> = [];
  try {
    rows = await readRows();
  } catch (e) {
    if (!isMissingTable(e)) console.error("[ai] could not read the AI settings, using the server key:", e);
  }
  const tools: LiveTool[] = rows
    .filter((t) => t.enabled)
    .map((t) => ({
      ...t,
      baseUrl: t.baseUrl || providerOf(t.provider)?.baseUrl || "",
      keys: t.keys
        .filter((k) => k.enabled)
        .flatMap((k) => {
          const apiKey = decryptSecret(k.secret);
          return apiKey ? [{ id: k.id, label: k.label, apiKey, refused: k.status === "invalid" && Date.now() - (k.lastErrorAt?.getTime() ?? 0) < HOUR }] : [];
        }),
    }));

  const envKey = process.env.GOOGLE_AI_API_KEY?.trim();
  if (envKey) {
    const key: LiveKey = { id: "env", label: "Server key", apiKey: envKey, refused: false };
    const google = tools.find((t) => t.provider === "google");
    if (google) {
      if (!google.keys.some((k) => k.apiKey === envKey)) google.keys.push(key);
    } else if (!rows.some((t) => t.provider === "google")) {
      tools.push({
        id: "env",
        provider: "google",
        name: "Google Gemini",
        baseUrl: "",
        textModels: list(process.env.GEMINI_TEXT_MODELS),
        imageModels: list(process.env.GEMINI_IMAGE_MODELS),
        speechModels: list(process.env.GEMINI_TTS_MODELS),
        keys: [key],
      });
    }
  }
  return tools;
}

const readRows = () =>
  prisma.aiTool.findMany({
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
    include: { keys: { orderBy: [{ priority: "asc" }, { createdAt: "asc" }] } },
  });

/** Remember how a key did, for the Settings page. Never breaks the AI request. */
export async function recordUse(keyId: string, result: { status: "ok" | "limited" | "invalid" | "error"; message?: string }) {
  if (keyId === "env") return;
  const now = new Date();
  const ok = result.status === "ok";
  await prisma.aiKey
    .updateMany({
      where: { id: keyId },
      data: ok
        ? { status: "ok", lastError: "", lastUsedAt: now, uses: { increment: 1 } }
        : { status: result.status, lastError: (result.message || "").slice(0, 300), lastErrorAt: now, fails: { increment: 1 } },
    })
    .catch((e) => console.warn("[ai] could not record key use:", e?.message));
}
