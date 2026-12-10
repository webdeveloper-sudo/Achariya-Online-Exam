/** Server-only: the flat question list behind the three AI Generator pages. */
import { parseLooseJSON } from "@/lib/paper/ai";
import { generateText } from "./run";

export function generateQuestions(prompt: string, label: string): Promise<unknown[]> {
  return generateText({
    prompt,
    json: true,
    label: `questions-${label}`,
    budgetMs: 115_000,
    parse: (text) => {
      const data = parseLooseJSON(text) as { questions?: unknown[] } | unknown[];
      const questions = Array.isArray(data) ? data : data.questions;
      if (!Array.isArray(questions) || !questions.length) throw new Error("The AI returned no questions.");
      return questions;
    },
  });
}
