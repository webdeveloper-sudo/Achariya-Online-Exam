/**
 * Who can use an assessment (shared by client and server).
 *
 * Teacher / principal: private = staff of their own campus, public = every campus.
 * Director:            private = the ticked campuses,       public = every campus.
 * Recruiter:           private = only them,  public = every recruiter. The campuses
 *                      say who the recruitment is for.
 */
import type { Panel } from "@/lib/paper/panels";

export interface CampusLite {
  id: string;
  name: string;
  city: string;
}

export interface CampusPick {
  all: boolean;
  ids: string[];
}

export interface Sharing {
  /** null = the author has not answered yet */
  isPublic: boolean | null;
  campuses: CampusPick;
}

export const ALL_CAMPUSES = "All campuses";
export const NO_SHARING: Sharing = { isPublic: null, campuses: { all: false, ids: [] } };

/** Sharing of a saved assessment, for prefilling the question when it is saved again. */
export function sharingOf(a: { isPublic?: boolean; campusIds?: string[]; recruitmentFor?: string }, list: CampusLite[] = []): Sharing {
  const target = (a.recruitmentFor || "").trim().toLowerCase();
  const all = target === ALL_CAMPUSES.toLowerCase() || target === "common";
  // Older assessments only stored the school's name.
  const byName = list.find((c) => c.name.toLowerCase() === target);
  return { isPublic: !!a.isPublic, campuses: { all, ids: a.campusIds?.length ? a.campusIds : byName ? [byName.id] : [] } };
}

/** The message to show when the question is not fully answered, or null. */
export function sharingError(panel: Panel, s: Sharing): string | null {
  if (s.isPublic === null) return "Choose private or public.";
  if (panel === "director" && !s.isPublic && !s.campuses.ids.length) return "Tick at least one campus, or choose all campuses.";
  if (panel === "recruitment" && !s.campuses.all && !s.campuses.ids.length) return "Tick at least one campus, or choose all campuses.";
  return null;
}

export const campusNames = (pick: CampusPick, list: CampusLite[]) =>
  pick.all ? ALL_CAMPUSES : list.filter((c) => pick.ids.includes(c.id)).map((c) => c.name).join("; ");

/** Printed at the top of a paper that is not for one particular campus. */
export const GROUP_NAME = "ACHARIYA WORLD CLASS EDUCATION";
export const headerCampus = (pick: CampusPick, list: CampusLite[]) => (pick.ids.length === 1 && campusNames(pick, list)) || GROUP_NAME;
