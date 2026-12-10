/** Classes and sections used by the student registry and the exam join form. */
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
export const GRADES = ["Pre-KG", "LKG", "UKG", ...ROMAN.map((r) => `Grade ${r}`)];
export const SECTIONS = ["A", "B", "C", "D", "E", "F", "G", "H"].map((s) => `Section ${s}`);

/** "8", "8th", "VIII", "Class 8", "grade viii" → "Grade VIII". Null when it is not a known class. */
export function parseGrade(v: unknown): string | null {
  const t = String(v ?? "").trim().toUpperCase().replace(/^(GRADE|CLASS|STD|STANDARD)[\s.:-]*/, "").replace(/(\d)(ST|ND|RD|TH)$/, "$1").trim();
  const kg = { PREKG: "Pre-KG", LKG: "LKG", UKG: "UKG" }[t.replace(/[\s.-]/g, "")];
  if (kg) return kg;
  const i = /^\d+$/.test(t) ? Number(t) - 1 : ROMAN.indexOf(t);
  return ROMAN[i] ? `Grade ${ROMAN[i]}` : null;
}

/** "b", "Sec B", "SECTION-B" → "Section B". */
export function parseSection(v: unknown): string | null {
  const t = String(v ?? "").trim().toUpperCase().replace(/^(SECTION|SEC)[\s.:-]*/, "").trim();
  return /^[A-H]$/.test(t) ? `Section ${t}` : null;
}
