/**
 * Panel (user type) configuration shared by client and server.
 * Each panel keeps its own assessment table; the paper builder is the same.
 */
export type Panel = "teacher" | "recruitment" | "director";

export const PANELS: Panel[] = ["teacher", "recruitment", "director"];

export interface PanelConfig {
  panel: Panel;
  label: string;
  /** localStorage key holding the panel's JWT. */
  tokenKey: string;
  /** JWT `role` value issued at login. */
  jwtRole: string;
  assessmentsPath: string;
  /** Where candidates take a live test, e.g. `/live/director/${token}`. */
  livePath: (token: string) => string;
}

export const PANEL_CONFIG: Record<Panel, PanelConfig> = {
  teacher: {
    panel: "teacher",
    label: "Teacher",
    tokenKey: "teacherToken",
    jwtRole: "Teacher",
    assessmentsPath: "/teacher/assessments",
    livePath: (t) => `/live/${t}`,
  },
  recruitment: {
    panel: "recruitment",
    label: "Recruitment",
    tokenKey: "recruiterToken",
    jwtRole: "Recruiter",
    assessmentsPath: "/recruitment/assessments",
    livePath: (t) => `/live/recruitment/${t}`,
  },
  director: {
    panel: "director",
    label: "Director",
    tokenKey: "directorToken",
    jwtRole: "Director",
    assessmentsPath: "/director/assessments",
    livePath: (t) => `/live/director/${t}`,
  },
};

export const isPanel = (v: unknown): v is Panel => PANELS.includes(v as Panel);
