"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, KeyRound, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import { Badge, Btn, Card, ConfirmDialog, Input, Label, Select } from "@/components/paper/ui";
import { useToast } from "@/components/Toast";
import { modelsFor, providerOf, PROVIDERS, TASKS, type AiTask } from "@/lib/ai/providers";
import { messageOf, staffFetch } from "@/lib/staff-api";

interface AiKey {
  id: string;
  label: string;
  last4: string;
  enabled: boolean;
  status: "untested" | "ok" | "limited" | "invalid" | "error";
  lastError: string;
  lastUsedAt: string | null;
  uses: number;
  fails: number;
  readable: boolean;
}
interface AiTool {
  id: string;
  provider: string;
  name: string;
  baseUrl: string;
  enabled: boolean;
  textModels: string[];
  imageModels: string[];
  speechModels: string[];
  keys: AiKey[];
}

const API = "/api/director/ai";
const FIELD: Record<AiTask, "textModels" | "imageModels" | "speechModels"> = { text: "textModels", image: "imageModels", speech: "speechModels" };

const STATUS: Record<AiKey["status"], { tone: "gray" | "green" | "amber" | "red"; label: string }> = {
  untested: { tone: "gray", label: "Not tested" },
  ok: { tone: "green", label: "Working" },
  limited: { tone: "amber", label: "Limit reached" },
  invalid: { tone: "red", label: "Refused" },
  error: { tone: "amber", label: "Had an error" },
};

const rank = (i: number) => (i === 0 ? "Primary" : `Backup ${i}`);
const usable = (t: AiTool) => t.enabled && t.keys.some((k) => k.enabled && k.readable);
function move<T>(list: T[], from: number, to: number): T[] {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

export default function SettingsPage() {
  const toast = useToast();
  const [tools, setTools] = useState<AiTool[] | null>(null);
  const [serverKey, setServerKey] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState<AiTool | "tool" | null>(null);
  const [models, setModels] = useState<{ tool: AiTool; list: string[] } | null>(null);
  const [deleting, setDeleting] = useState<{ url: string; title: string; message: string } | null>(null);

  const load = useCallback(
    () =>
      staffFetch<{ tools: AiTool[]; serverKey: boolean }>("director", API)
        .then((d) => {
          setTools(d.tools);
          setServerKey(d.serverKey);
          setError("");
          return d.tools;
        })
        .catch((e) => {
          setError(messageOf(e));
          return null;
        }),
    [],
  );
  useEffect(() => {
    load();
  }, [load]);

  /** Run one change, show its message and reload the list. */
  const act = async (id: string, url: string, method: string, body?: unknown) => {
    setBusy(id);
    try {
      const d = await staffFetch("director", url, method, body);
      if (d.status && d.status !== "ok") toast.error(d.message, 8000);
      else toast.success(d.message);
      return d;
    } catch (e) {
      toast.error(messageOf(e), 8000);
    } finally {
      await load();
      setBusy("");
    }
  };
  const added = async (toolId: string | null, message: string, list: string[]) => {
    setAdding(null);
    toast.success(message);
    const fresh = await load();
    // A tool without default models can't be used until one is chosen.
    const tool = toolId && fresh?.find((t) => t.id === toolId);
    if (tool && !modelsFor(tool, "text").length) setModels({ tool, list });
  };
  const remove = (d: { url: string }) => {
    setDeleting(null);
    act("delete", d.url, "DELETE");
  };

  const hasGemini = tools?.some((t) => t.provider === "google");

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-8 pb-12 space-y-6">
      <ConfirmDialog
        open={!!deleting}
        title={deleting?.title ?? ""}
        message={deleting?.message ?? ""}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        onCancel={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
      />
      {adding && <AddKeyDialog tool={adding === "tool" ? null : adding} taken={(tools ?? []).map((t) => t.provider)} onClose={() => setAdding(null)} onAdded={added} />}
      {models && (
        <ModelsDialog
          tool={models.tool}
          list={models.list}
          onClose={() => setModels(null)}
          onSaved={(m) => {
            setModels(null);
            toast.success(m);
            load();
          }}
        />
      )}

      <div className="flex items-start gap-4 flex-wrap">
        <div className="flex-1 min-w-[240px]">
          <h1 className="text-2xl font-semibold text-gray-900">Settings</h1>
          <p className="text-sm text-gray-600 mt-1">
            AI tools and API keys for the whole portal. The primary tool and key are used first. When one is used up or fails, the next one takes over by itself.
          </p>
        </div>
        {tools && (
          <Btn variant="primary" onClick={() => setAdding("tool")}>
            <Plus size={14} /> Add AI tool
          </Btn>
        )}
      </div>

      {error ? (
        <Card className="p-6 text-sm text-red-600 flex items-center gap-3 flex-wrap">
          {error} <Btn onClick={load}>Try again</Btn>
        </Card>
      ) : !tools ? (
        <Loader variant="card" message="Loading settings..." className="min-h-[250px]" />
      ) : (
        <>
          <InUse tools={tools} serverKey={serverKey} />

          {tools.map((t, i) => {
            const needsModel = !modelsFor(t, "text").length;
            return (
              <Card key={t.id} className="p-5 space-y-4">
                <section aria-label={t.name} className="space-y-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    <div className="flex-1 min-w-[200px]">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="text-base font-semibold text-gray-900">{t.name}</h2>
                        <Badge tone={i === 0 ? "blue" : "gray"}>{rank(i)}</Badge>
                        {!t.enabled && <Badge>Off</Badge>}
                        {needsModel && <Badge tone="red">Choose a model</Badge>}
                      </div>
                      {t.baseUrl && <p className="text-xs text-gray-600 mt-0.5 break-all">{t.baseUrl}</p>}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <Btn disabled={i === 0 || !!busy} onClick={() => act("order", API, "PUT", { tools: move(tools, i, i - 1).map((x) => x.id) })} aria-label={`Move ${t.name} up`}>
                        <ArrowUp size={13} />
                      </Btn>
                      <Btn disabled={i === tools.length - 1 || !!busy} onClick={() => act("order", API, "PUT", { tools: move(tools, i, i + 1).map((x) => x.id) })} aria-label={`Move ${t.name} down`}>
                        <ArrowDown size={13} />
                      </Btn>
                      {i > 0 && (
                        <Btn disabled={!!busy} onClick={() => act("order", API, "PUT", { tools: move(tools, i, 0).map((x) => x.id) })}>
                          Make primary
                        </Btn>
                      )}
                      <Btn onClick={() => setModels({ tool: t, list: [] })}>
                        <SlidersHorizontal size={13} /> Models
                      </Btn>
                      <Btn disabled={!!busy} onClick={() => act(t.id, `${API}/${t.id}`, "PATCH", { enabled: !t.enabled })}>
                        {t.enabled ? "Turn off" : "Turn on"}
                      </Btn>
                      <Btn
                        variant="danger"
                        aria-label={`Delete ${t.name}`}
                        onClick={() => setDeleting({ url: `${API}/${t.id}`, title: `Delete ${t.name}?`, message: `The tool and its ${t.keys.length} ${t.keys.length === 1 ? "key" : "keys"} will be deleted. This can't be undone.` })}
                      >
                        <Trash2 size={13} />
                      </Btn>
                    </div>
                  </div>

                  <ol className="border border-gray-200 rounded-lg divide-y divide-gray-200">
                    {t.keys.map((k, n) => (
                      <KeyRow
                        key={k.id}
                        k={k}
                        rank={rank(n)}
                        busy={busy}
                        onUp={n > 0 ? () => act("order", API, "PUT", { toolId: t.id, keys: move(t.keys, n, n - 1).map((x) => x.id) }) : undefined}
                        onDown={n < t.keys.length - 1 ? () => act("order", API, "PUT", { toolId: t.id, keys: move(t.keys, n, n + 1).map((x) => x.id) }) : undefined}
                        onTest={() => act(k.id, `${API}/keys/${k.id}`, "POST")}
                        onToggle={() => act(k.id, `${API}/keys/${k.id}`, "PATCH", { enabled: !k.enabled })}
                        onDelete={() => setDeleting({ url: `${API}/keys/${k.id}`, title: `Delete ${k.label}?`, message: `The key ending in ${k.last4} will be deleted. This can't be undone.` })}
                      />
                    ))}
                    {t.provider === "google" && serverKey && <ServerKeyRow rank={rank(t.keys.length)} />}
                    {!t.keys.length && !(t.provider === "google" && serverKey) && <li className="p-4 text-xs text-gray-600">No keys yet. This tool is skipped until you add one.</li>}
                  </ol>
                  <Btn onClick={() => setAdding(t)}>
                    <Plus size={13} /> Add backup key
                  </Btn>
                </section>
              </Card>
            );
          })}

          {!hasGemini && serverKey && (
            <Card className="p-5 space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-gray-900">Google Gemini</h2>
                <Badge tone={tools.length ? "gray" : "blue"}>{rank(tools.length)}</Badge>
              </div>
              <ol className="border border-gray-200 rounded-lg">
                <ServerKeyRow rank="Primary" />
              </ol>
            </Card>
          )}
          {!tools.length && !serverKey && <Card className="p-12 text-center text-sm text-gray-600">No AI keys yet. Use Add AI tool to add Gemini, Claude, ChatGPT or another tool.</Card>}
        </>
      )}
    </div>
  );
}

/** What answers each kind of request right now, in order. */
function InUse({ tools, serverKey }: { tools: AiTool[]; serverKey: boolean }) {
  const rowsFor = (task: AiTask) => {
    const names = tools.filter((t) => (usable(t) || (t.enabled && t.provider === "google" && serverKey)) && modelsFor(t, task).length).map((t) => t.name);
    if (serverKey && !tools.some((t) => t.provider === "google")) names.push("Google Gemini");
    return names;
  };
  return (
    <Card className="p-5">
      <h2 className="text-sm font-semibold text-gray-900">What is used for what</h2>
      <dl className="mt-3 grid sm:grid-cols-3 gap-4">
        {TASKS.map((task) => {
          const names = rowsFor(task.id);
          return (
            <div key={task.id}>
              <dt className="text-xs text-gray-600">{task.label}</dt>
              <dd className="text-sm text-gray-900 mt-0.5">{names.length ? names.join(", then ") : <span className="text-red-600">Nothing set up</span>}</dd>
              <p className="text-2xs text-gray-600 mt-0.5">{task.help}</p>
            </div>
          );
        })}
      </dl>
      <p className="text-2xs text-gray-600 mt-3">Spoken answers are marked by Gemini only, because the other tools here can&apos;t listen to recordings. Question paper PDFs are read by Gemini, Claude or ChatGPT.</p>
    </Card>
  );
}

function KeyRow({ k, rank, busy, onUp, onDown, onTest, onToggle, onDelete }: { k: AiKey; rank: string; busy: string; onUp?: () => void; onDown?: () => void; onTest: () => void; onToggle: () => void; onDelete: () => void }) {
  const s = k.readable ? STATUS[k.status] : { tone: "red" as const, label: "Can't be read" };
  const note = !k.readable ? "The server's secret has changed. Delete this key and add it again." : k.status !== "ok" ? k.lastError : "";
  return (
    <li className="p-4 flex items-center gap-3 flex-wrap">
      <KeyRound size={15} className="text-gray-500 shrink-0" />
      <div className="flex-1 min-w-[180px]">
        <div className="flex items-center gap-2 flex-wrap text-sm text-gray-900">
          <span className="font-medium">{k.label}</span>
          <span className="text-xs text-gray-600 tabular-nums">•••• {k.last4}</span>
          <span className="text-xs text-gray-600">{rank}</span>
          {k.enabled ? <Badge tone={s.tone}>{s.label}</Badge> : <Badge>Off</Badge>}
        </div>
        <p className="text-2xs text-gray-600 mt-0.5">
          {k.uses ? `Used ${k.uses} ${k.uses === 1 ? "time" : "times"}${k.lastUsedAt ? `, last on ${new Date(k.lastUsedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : ""}` : "Not used yet"}
          {k.fails ? ` · failed ${k.fails} ${k.fails === 1 ? "time" : "times"}` : ""}
        </p>
        {note && <p className="text-2xs text-gray-700 mt-0.5 break-words">{note}</p>}
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        <Btn disabled={!onUp || !!busy} onClick={onUp} aria-label={`Move ${k.label} up`}>
          <ArrowUp size={13} />
        </Btn>
        <Btn disabled={!onDown || !!busy} onClick={onDown} aria-label={`Move ${k.label} down`}>
          <ArrowDown size={13} />
        </Btn>
        <Btn disabled={!!busy || !k.readable} onClick={onTest}>
          {busy === k.id && <Spinner size={13} />} Test
        </Btn>
        <Btn disabled={!!busy} onClick={onToggle}>
          {k.enabled ? "Turn off" : "Turn on"}
        </Btn>
        <Btn variant="danger" onClick={onDelete} aria-label={`Delete ${k.label}`}>
          <Trash2 size={13} />
        </Btn>
      </div>
    </li>
  );
}

function ServerKeyRow({ rank }: { rank: string }) {
  return (
    <li className="p-4 flex items-center gap-3">
      <KeyRound size={15} className="text-gray-500 shrink-0" />
      <div>
        <p className="text-sm text-gray-900">
          <span className="font-medium">Server key</span> <span className="text-xs text-gray-600 ml-1">{rank}</span>
        </p>
        <p className="text-2xs text-gray-600 mt-0.5">Set on the server as GOOGLE_AI_API_KEY. It is used after the keys you add here, and can only be changed on the server.</p>
      </div>
    </li>
  );
}

function Dialog({ title, onClose, onSubmit, children }: { title: string; onClose: () => void; onSubmit: (e: React.FormEvent) => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={onSubmit} className="bg-white border border-gray-200 shadow-lg w-full max-w-lg p-6 space-y-4 rounded-xl max-h-full overflow-y-auto">
        <div className="flex items-center">
          <h2 className="text-lg font-semibold text-gray-900 flex-1">{title}</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>
        {children}
      </form>
    </div>
  );
}

/** Adds a tool with its first key, or (with `tool`) one more key to it. */
function AddKeyDialog({ tool, taken, onClose, onAdded }: { tool: AiTool | null; taken: string[]; onClose: () => void; onAdded: (toolId: string | null, message: string, models: string[]) => void }) {
  const options = PROVIDERS.filter((p) => p.id === "custom" || !taken.includes(p.id));
  const [form, setForm] = useState({ provider: tool?.provider ?? (options[0].id as string), name: "", baseUrl: "", label: "", key: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const provider = providerOf(form.provider);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const d = await staffFetch("director", tool ? `${API}/${tool.id}` : API, "POST", form);
      onAdded(d.toolId ?? tool?.id ?? null, d.message, d.models ?? []);
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <Dialog title={tool ? `Add a key to ${tool.name}` : "Add AI tool"} onClose={onClose} onSubmit={save}>
      {!tool && (
        <div>
          <Label>Tool</Label>
          <Select aria-label="Tool" value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
            {options.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </div>
      )}
      {!tool && form.provider === "custom" && (
        <>
          <div>
            <Label>Tool name *</Label>
            <Input required aria-label="Tool name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label>Service address *</Label>
            <Input required type="url" aria-label="Service address" placeholder="https://api.example.com/v1" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} />
          </div>
        </>
      )}
      <div>
        <Label>API key *</Label>
        <Input required type="password" autoComplete="new-password" aria-label="API key" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} />
        <p className="text-2xs text-gray-600 mt-1">
          The key is checked first, then stored encrypted. It is never shown again.
          {provider?.keyUrl && (
            <a href={provider.keyUrl} target="_blank" rel="noreferrer" className="ml-1 text-brand-700 underline inline-flex items-center gap-0.5">
              Get a key <ExternalLink size={10} />
            </a>
          )}
        </p>
      </div>
      <div>
        <Label>Key name</Label>
        <Input aria-label="Key name" placeholder="e.g. School account" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
      </div>
      {provider?.id === "google" && <p className="text-2xs text-gray-600">Keys from the same Google project share one usage limit. Use a different project for each backup key.</p>}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary" disabled={busy}>
          {busy && <Spinner size={14} />} Check and add
        </Btn>
      </div>
    </Dialog>
  );
}

function ModelsDialog({ tool, list, onClose, onSaved }: { tool: AiTool; list: string[]; onClose: () => void; onSaved: (m: string) => void }) {
  const toast = useToast();
  const provider = providerOf(tool.provider);
  const tasks = TASKS.filter((t) => provider?.models[t.id]);
  const [form, setForm] = useState({ textModels: tool.textModels.join(", "), imageModels: tool.imageModels.join(", "), speechModels: tool.speechModels.join(", ") });
  const [available, setAvailable] = useState(list);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const key = tool.keys.find((k) => k.enabled && k.readable) ?? tool.keys.find((k) => k.readable);

  const loadList = async () => {
    setBusy("list");
    try {
      const d = await staffFetch("director", `${API}/keys/${key!.id}`, "POST");
      if (d.status !== "ok") toast.error(d.message, 8000);
      setAvailable(d.models);
    } catch (e) {
      toast.error(messageOf(e));
    } finally {
      setBusy("");
    }
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("save");
    setError("");
    try {
      onSaved((await staffFetch("director", `${API}/${tool.id}`, "PATCH", form)).message);
    } catch (err) {
      setError(messageOf(err));
      setBusy("");
    }
  };
  const add = (field: (typeof FIELD)[AiTask], model: string) => setForm((f) => ({ ...f, [field]: f[field].trim() ? `${f[field].replace(/[,\s]+$/, "")}, ${model}` : model }));

  return (
    <Dialog title={`Models for ${tool.name}`} onClose={onClose} onSubmit={save}>
      <p className="text-xs text-gray-600">The first model is used, the others are its backups. Leave a box empty to use the recommended models.</p>
      {tasks.map((t) => {
        const field = FIELD[t.id];
        const defaults = provider!.models[t.id]!;
        return (
          <div key={t.id}>
            <Label>{t.label + (defaults.length ? "" : " *")}</Label>
            <Input required={!defaults.length} aria-label={t.label} placeholder={defaults.join(", ") || "Model name"} value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />
            {available.length > 0 && (
              <Select aria-label={`Add a model for ${t.label}`} className="mt-2" value="" onChange={(e) => e.target.value && add(field, e.target.value)}>
                <option value="">Add a model from the list ({available.length})</option>
                {available.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </Select>
            )}
          </div>
        );
      })}
      {!available.length && key && (
        <Btn onClick={loadList} disabled={!!busy}>
          {busy === "list" && <Spinner size={13} />} Show the models this key can use
        </Btn>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-600">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="primary" disabled={!!busy}>
          {busy === "save" && <Spinner size={14} />} Save models
        </Btn>
      </div>
    </Dialog>
  );
}
