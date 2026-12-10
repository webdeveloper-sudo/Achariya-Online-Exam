import { prisma } from "@/lib/db";
import { checkKey } from "@/lib/ai/run";
import { decryptSecret } from "@/lib/ai/secret";
import { cleanText, directorAction, SettingsError } from "@/lib/ai/settings";

type Ctx = { params: Promise<{ id: string }> };

async function keyOr404(ctx: Ctx) {
  const key = await prisma.aiKey.findUnique({ where: { id: (await ctx.params).id }, include: { tool: true } });
  if (!key) throw new SettingsError("This key is no longer in the list.", 404);
  return key;
}

/** Test a key. It only asks the provider for its list of models, which is free. */
export function POST(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const key = await keyOr404(ctx);
    const apiKey = decryptSecret(key.secret);
    if (!apiKey) throw new SettingsError("This key can't be read any more because the server's secret has changed. Delete it and add it again.", 409);
    const check = await checkKey(key.tool, apiKey);
    await prisma.aiKey.update({ where: { id: key.id }, data: { status: check.status, lastError: check.message.slice(0, 300), lastErrorAt: check.message ? new Date() : null } });
    return { status: check.status, models: check.models, message: check.status === "ok" ? `${key.label} works.` : `${key.label}: ${check.message}` };
  });
}

/** Rename a key or switch it on or off. Body: { label?, enabled? } */
export function PATCH(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const key = await keyOr404(ctx);
    const body = await request.json();
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") throw new SettingsError("Unknown status.");
    const label = body.label === undefined ? key.label : cleanText(body.label);
    if (!label) throw new SettingsError("Give the key a name.");
    await prisma.aiKey.update({ where: { id: key.id }, data: { label, enabled: body.enabled ?? key.enabled } });
    return { message: "Key saved." };
  });
}

export function DELETE(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const key = await keyOr404(ctx);
    await prisma.aiKey.delete({ where: { id: key.id } });
    return { message: "Key deleted." };
  });
}
