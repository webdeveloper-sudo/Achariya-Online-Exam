import { prisma } from "@/lib/db";
import { providerOf } from "@/lib/ai/providers";
import { decryptSecret } from "@/lib/ai/secret";
import { addKey, cleanBaseUrl, cleanText, directorAction, SettingsError } from "@/lib/ai/settings";

const ORDER = [{ priority: "asc" as const }, { createdAt: "asc" as const }];

/** Every tool with its keys, in order. The keys themselves are never sent, only their last 4 characters. */
export function GET(request: Request) {
  return directorAction(request, async () => {
    const tools = await prisma.aiTool.findMany({ orderBy: ORDER, include: { keys: { orderBy: ORDER } } });
    return {
      tools: tools.map(({ keys, ...t }) => ({
        ...t,
        keys: keys.map(({ secret, ...k }) => ({ ...k, readable: decryptSecret(secret) !== null })),
      })),
      serverKey: !!process.env.GOOGLE_AI_API_KEY?.trim(),
    };
  });
}

/** Add a tool with its first key. Body: { provider, name?, baseUrl?, label?, key } */
export function POST(request: Request) {
  return directorAction(request, async () => {
    const body = await request.json();
    const provider = providerOf(String(body.provider));
    if (!provider) throw new SettingsError("Choose a tool.");
    const custom = provider.id === "custom";
    const name = custom ? cleanText(body.name) : provider.name;
    if (!name) throw new SettingsError("Give the tool a name.");
    if (!custom && (await prisma.aiTool.findFirst({ where: { provider: provider.id } }))) throw new SettingsError(`${provider.name} is already in the list. Add the key there as a backup.`, 409);
    const baseUrl = custom ? cleanBaseUrl(body.baseUrl) : "";
    const last = await prisma.aiTool.aggregate({ _max: { priority: true } });
    const tool = await prisma.aiTool.create({ data: { provider: provider.id, name, baseUrl, priority: (last._max.priority ?? -1) + 1 } });
    try {
      const { check } = await addKey(tool, body);
      return { message: `${name} added.`, toolId: tool.id, models: check.models };
    } catch (e) {
      await prisma.aiTool.delete({ where: { id: tool.id } });
      throw e;
    }
  });
}

/** Set the order. Body: { tools: [ids] } or { toolId, keys: [ids] }, first = used first. */
export function PUT(request: Request) {
  return directorAction(request, async () => {
    const body = await request.json();
    const ids: string[] = (Array.isArray(body.tools) ? body.tools : Array.isArray(body.keys) ? body.keys : []).map(String);
    const now = Array.isArray(body.tools)
      ? await prisma.aiTool.findMany({ select: { id: true } })
      : await prisma.aiKey.findMany({ where: { toolId: String(body.toolId) }, select: { id: true } });
    if (!ids.length || new Set(ids).size !== now.length || ids.length !== now.length || !now.every((r) => ids.includes(r.id))) throw new SettingsError("The list has changed. Reload the page and try again.", 409);
    await prisma.$transaction(ids.map((id, priority) => (Array.isArray(body.tools) ? prisma.aiTool.update({ where: { id }, data: { priority } }) : prisma.aiKey.update({ where: { id }, data: { priority } }))));
    return { message: "Order saved." };
  });
}
