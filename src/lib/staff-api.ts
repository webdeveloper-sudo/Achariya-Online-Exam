"use client";
/** JSON request with a workspace's token. Throws with the server's message. */
export async function staffFetch<T = any>(workspace: "director" | "teacher", url: string, method = "GET", body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${localStorage.getItem(`${workspace}Token`)}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong.");
  return data;
}
export const messageOf = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong.");
