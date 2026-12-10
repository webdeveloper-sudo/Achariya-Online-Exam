/** Student rows: one set of checks for the form, the Excel preview and the API. */
import { parseGrade, parseSection } from "@/lib/grades";

export interface StudentInput {
  studentId: string;
  name: string;
  grade: string;
  section: string;
  parentName: string;
  parentPhone: string;
  email: string;
}

export const MAX_IMPORT = 2000;

/** Excel headings, with the other spellings people use. The first is the one in the template. */
export const STUDENT_COLUMNS: { key: keyof StudentInput; title: string; also: string[] }[] = [
  { key: "studentId", title: "Student ID", also: ["rollno", "rollnumber", "admissionno", "admissionnumber", "id", "regno"] },
  { key: "name", title: "Full Name", also: ["name", "studentname"] },
  { key: "grade", title: "Grade", also: ["class", "standard", "std"] },
  { key: "section", title: "Section", also: ["sec"] },
  { key: "parentName", title: "Parent Name", also: ["fathername", "mothername", "guardian", "guardianname"] },
  { key: "parentPhone", title: "Parent Mobile", also: ["mobile", "mobileno", "phone", "parentphone", "contact"] },
  { key: "email", title: "Email", also: ["emailid", "parentemail"] },
];

const text = (v: unknown, max = 120) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

/** Clean one row. `error` says what is wrong; the row is usable only without it. */
export function cleanStudent(row: Record<string, unknown>): { value: StudentInput; error?: string } {
  const grade = parseGrade(row.grade);
  const section = parseSection(row.section);
  const value: StudentInput = {
    studentId: text(row.studentId, 40),
    name: text(row.name),
    grade: grade ?? text(row.grade, 20),
    section: section ?? text(row.section, 20),
    parentName: text(row.parentName),
    parentPhone: text(row.parentPhone, 20),
    email: text(row.email).toLowerCase(),
  };
  const problems = [
    !value.studentId && "no student ID",
    !value.name && "no name",
    !grade && (value.grade ? `"${value.grade}" is not a class` : "no class"),
    !section && (value.section ? `"${value.section}" is not a section (A to H)` : "no section"),
    value.email && !/^\S+@\S+\.\S+$/.test(value.email) && "email is not valid",
    value.parentPhone && value.parentPhone.replace(/\D/g, "").length < 10 && "mobile number is too short",
  ].filter(Boolean) as string[];
  if (!problems.length) return { value };
  const joined = problems.join(", ");
  return { value, error: joined[0].toUpperCase() + joined.slice(1) };
}
