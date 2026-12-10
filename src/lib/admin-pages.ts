/**
 * The admin pages the director can hand out. Ids match the tabs of
 * /admin/dashboard. Director pages are deliberately not in this list: they can
 * never be granted, so only the director can open every page.
 */
export const ADMIN_PAGES = [
  { id: "teachers", label: "Educators Registry", group: "Teacher Activities", hint: "Staff list and profile details" },
  { id: "assessments", label: "All Assessments", group: "Teacher Activities", hint: "Every teacher's assessments" },
  { id: "live_sessions", label: "Conducted Sessions", group: "Teacher Activities", hint: "Live sessions and student results" },
  { id: "recruiter_candidates", label: "Candidate Registry", group: "Recruiter Activities", hint: "Recruitment candidates and their scores" },
  { id: "recruiter_sessions", label: "Recruiter Conducted Sessions", group: "Recruiter Activities", hint: "Recruitment sessions and results" },
  { id: "recruiter_assessments", label: "Recruiters Assessments", group: "Recruiter Activities", hint: "Every recruiter's assessments" },
] as const;

export type AdminPage = (typeof ADMIN_PAGES)[number]["id"];
export const ALL_ADMIN_PAGES: AdminPage[] = ADMIN_PAGES.map((p) => p.id);

/** Keep only known page ids, without duplicates. */
export const cleanPages = (v: unknown): AdminPage[] => (Array.isArray(v) ? ALL_ADMIN_PAGES.filter((p) => v.includes(p)) : []);

export type StaffRole = "Director" | "Admin" | "Principal" | "Teacher" | "Recruiter";

export interface StaffUser {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  /** admin pages this person can open */
  pages: AdminPage[];
  /** teachers and principals: the campus the director linked them to */
  campus?: { id: string; name: string } | null;
  /** where they land after signing in */
  home: string;
}
