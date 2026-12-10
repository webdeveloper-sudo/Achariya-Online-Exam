"use client";
import { useEffect, useState } from "react";
import type { StaffRole, StaffUser } from "@/lib/admin-pages";

/** The one place every staff role signs in. */
export const STAFF_LOGIN = "/admin";

type Workspace = "admin" | "director" | "recruiter" | "teacher";
const WORKSPACES: Workspace[] = ["admin", "director", "recruiter", "teacher"];
const WORKSPACE: Record<StaffRole, Workspace> = { Admin: "admin", Director: "director", Recruiter: "recruiter", Teacher: "teacher", Principal: "teacher" };

export function clearSession() {
  for (const w of WORKSPACES) {
    localStorage.removeItem(`${w}Token`);
    localStorage.removeItem(`${w}User`);
  }
}

/**
 * Store a sign-in. Each workspace reads its own key, so anyone who may open
 * admin pages also gets the admin key (with the same token).
 */
export function saveSession(token: string, user: StaffUser) {
  clearSession();
  const keys = new Set<Workspace>([WORKSPACE[user.role]]);
  if (user.pages.length) keys.add("admin");
  for (const w of keys) {
    localStorage.setItem(`${w}Token`, token);
    localStorage.setItem(`${w}User`, JSON.stringify(user));
  }
}

export async function fetchMe(token: string): Promise<{ status: number; user?: StaffUser }> {
  const res = await fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, user: res.ok ? data.user : undefined };
}

export function anyToken(): string | null {
  for (const w of ["director", "admin", "recruiter", "teacher"] as Workspace[]) {
    const t = localStorage.getItem(`${w}Token`);
    if (t) return t;
  }
  return null;
}

/**
 * The signed-in person, re-read from the server so page access changed by the
 * director shows up without signing in again. Signs out when the account is gone.
 */
export function useStaff(workspace: Workspace): StaffUser | null {
  const [user, setUser] = useState<StaffUser | null>(null);
  useEffect(() => {
    const token = localStorage.getItem(`${workspace}Token`);
    if (!token) return;
    let live = true;
    fetchMe(token)
      .then(({ status, user }) => {
        if (!live) return;
        if (status === 401) {
          clearSession();
          window.location.assign(STAFF_LOGIN);
        } else if (user) {
          saveSession(token, user);
          setUser(user);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [workspace]);
  return user;
}
