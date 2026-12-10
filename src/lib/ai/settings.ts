/** Server-only: shared by the director's Settings routes. */
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireDirector } from "@/lib/access";
import { providerOf } from "./providers";
import { checkKey } from "./run";
import { decryptSecret, encryptSecret } from "./secret";
import { isMissingTable } from "./store";

export class SettingsError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

/** Runs a Settings action for the director only, with readable errors. */
export async function directorAction(request: Request, run: () => Promise<Record<string, unknown>>) {
  try {
    const { denied } = await requireDirector(request);
    if (denied) return denied;
    return NextResponse.json({ success: true, ...(await run()) });
  } catch (err) {
    if (err instanceof SettingsError) return NextResponse.json({ success: false, message: err.message }, { status: err.status });
    if (isMissingTable(err)) return NextResponse.json({ success: false, message: "The AI settings tables are not in the database yet. Apply prisma/sql/2026-12-10c_ai_settings.sql first." }, { status: 503 });
    console.error("[ai-settings]", err);
    return NextResponse.json({ success: false, message: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export const cleanText = (v: unknown, max = 80) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);
export const cleanModels = (v: unknown) => [...new Set((Array.isArray(v) ? v : String(v ?? "").split(",")).map((m) => cleanText(m, 120)).filter(Boolean))].slice(0, 10);

/** Address of an "other" service. Only public https addresses: the server calls it with a key. */
export function cleanBaseUrl(v: unknown): string {
  let url: URL;
  try {
    url = new URL(cleanText(v, 300));
  } catch {
    throw new SettingsError("Enter the service address, for example https://api.example.com/v1");
  }
  const host = url.hostname.toLowerCase();
  const isPrivate = !host.includes(".") || /^[\d.]+$|^\[|\.(local|internal|localhost)$/.test(host);
  if (url.protocol !== "https:" || isPrivate || url.username) throw new SettingsError("The service address must be a public https:// address.");
  return url.toString().replace(/\/+$/, "");
}

/** Check a new key with its provider and save it as the tool's last backup. */
export async function addKey(tool: { id: string; provider: string; baseUrl: string }, body: { label?: unknown; key?: unknown }) {
  const apiKey = String(body.key ?? "").trim();
  if (apiKey.length < 8 || /\s/.test(apiKey)) throw new SettingsError("Paste the whole API key, without spaces.");
  const keys = await prisma.aiKey.findMany({ where: { toolId: tool.id } });
  if (keys.some((k) => decryptSecret(k.secret) === apiKey)) throw new SettingsError("This key is already in the list.", 409);

  const check = await checkKey(tool, apiKey);
  if (check.status === "invalid") throw new SettingsError(`${providerOf(tool.provider)?.name ?? "The service"} refused this key. Check that you copied all of it.`);
  let secret: string;
  try {
    secret = encryptSecret(apiKey);
  } catch (e) {
    throw new SettingsError((e as Error).message, 500);
  }
  const row = await prisma.aiKey.create({
    data: {
      toolId: tool.id,
      label: cleanText(body.label) || `Key ${keys.length + 1}`,
      secret,
      last4: apiKey.slice(-4),
      priority: Math.max(-1, ...keys.map((k) => k.priority)) + 1,
      status: check.status,
      lastError: check.message,
      lastErrorAt: check.message ? new Date() : null,
    },
  });
  return { id: row.id, check };
}

export async function toolOr404(id: string) {
  const tool = await prisma.aiTool.findUnique({ where: { id } });
  if (!tool) throw new SettingsError("This tool is no longer in the list.", 404);
  return tool;
}
