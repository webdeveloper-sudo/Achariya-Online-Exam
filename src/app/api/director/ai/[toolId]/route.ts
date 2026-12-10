import { prisma } from "@/lib/db";
import { addKey, cleanModels, directorAction, SettingsError, toolOr404 } from "@/lib/ai/settings";

type Ctx = { params: Promise<{ toolId: string }> };

/** Add a backup key to a tool. Body: { label?, key } */
export function POST(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const tool = await toolOr404((await ctx.params).toolId);
    const { check } = await addKey(tool, await request.json());
    return { message: "Key added.", models: check.models };
  });
}

/** Switch a tool on or off, or choose its models. Body: { enabled?, textModels?, imageModels?, speechModels? } */
export function PATCH(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const tool = await toolOr404((await ctx.params).toolId);
    const body = await request.json();
    if (body.enabled !== undefined && typeof body.enabled !== "boolean") throw new SettingsError("Unknown status.");
    const models = (k: "textModels" | "imageModels" | "speechModels") => (body[k] === undefined ? tool[k] : cleanModels(body[k]));
    await prisma.aiTool.update({
      where: { id: tool.id },
      data: { enabled: body.enabled ?? tool.enabled, textModels: models("textModels"), imageModels: models("imageModels"), speechModels: models("speechModels") },
    });
    return { message: body.enabled === undefined ? "Models saved." : body.enabled ? `${tool.name} is on.` : `${tool.name} is off.` };
  });
}

/** Remove a tool and all its keys. */
export function DELETE(request: Request, ctx: Ctx) {
  return directorAction(request, async () => {
    const tool = await toolOr404((await ctx.params).toolId);
    await prisma.aiTool.delete({ where: { id: tool.id } });
    return { message: `${tool.name} removed.` };
  });
}
