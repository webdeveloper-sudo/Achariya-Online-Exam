/**
 * "Out of" total for an assessment's flat `questions` column.
 * Legacy assessments: one mark per question (the old behaviour).
 * Structured papers (format 2): the flattened list carries each question's
 * share of the paper's marks (`maxContribution`), so the total is the paper's
 * marks — including "answer N of M" parts.
 */
export function legacyTotal(qs: unknown): number {
  if (!Array.isArray(qs)) return 0;
  if (!qs.some((q: any) => q && typeof q === "object" && "v2Type" in q)) return qs.length;
  const sum = qs.reduce((t: number, q: any) => t + (Number(q?.maxContribution ?? q?.marks) || 0), 0);
  return Math.round(sum);
}
