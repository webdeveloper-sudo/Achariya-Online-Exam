"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, X } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { Badge, Btn } from "@/components/paper/ui";
import { messageOf, staffFetch } from "@/lib/staff-api";
import { cleanStudent, MAX_IMPORT, STUDENT_COLUMNS, type StudentInput } from "@/lib/students";

type Row = { line: number; value: StudentInput; error?: string };

async function downloadTemplate() {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([
    STUDENT_COLUMNS.map((c) => c.title),
    ["2026-0001", "Example Student (delete this row)", "Grade VIII", "Section A", "Parent name", "9876543210", "parent@example.com"],
  ]);
  sheet["!cols"] = STUDENT_COLUMNS.map((c) => ({ wch: c.key === "name" || c.key === "email" ? 32 : 18 }));
  const help = XLSX.utils.aoa_to_sheet([
    ["Column", "What to write"],
    ["Student ID", "Required. Roll or admission number, different for every student of your school"],
    ["Full Name", "Required"],
    ["Grade", "Required. Pre-KG, LKG, UKG, or Grade I to Grade XII (8 and VIII also work)"],
    ["Section", "Required. A to H"],
    ["Parent Name, Parent Mobile, Email", "Optional"],
  ]);
  help["!cols"] = [{ wch: 34 }, { wch: 80 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Students");
  XLSX.utils.book_append_sheet(book, help, "Help");
  XLSX.writeFile(book, "students-template.xlsx");
}

const plain = (v: unknown) => String(v ?? "").toLowerCase().replace(/[^a-z]/g, "");
const columnOf = (head: unknown) => STUDENT_COLUMNS.find((c) => plain(c.title) === plain(head) || c.also.includes(plain(head)))?.key;

async function readSheet(file: File): Promise<Row[]> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(await file.arrayBuffer());
  const cells = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, raw: false, defval: "", blankrows: true });
  // Headings may sit below a school name or a title.
  const top = cells.slice(0, 15).findIndex((r) => {
    const keys = r.map(columnOf);
    return keys.includes("studentId") && keys.includes("name");
  });
  if (top < 0) throw new Error("No headings found. The sheet needs at least Student ID, Full Name, Grade and Section. Download the template to see the format.");
  const columns = cells[top].map(columnOf);
  const seen = new Set<string>();
  const rows: Row[] = [];
  cells.slice(top + 1).forEach((r, i) => {
    if (!r.some((v) => String(v).trim())) return;
    const raw: Record<string, unknown> = {};
    columns.forEach((k, c) => {
      if (k && !raw[k]) raw[k] = r[c];
    });
    const row: Row = { line: top + i + 2, ...cleanStudent(raw) };
    const id = row.value.studentId.toLowerCase();
    if (!row.error && seen.has(id)) row.error = "This ID appears twice in the sheet";
    seen.add(id);
    rows.push(row);
  });
  if (!rows.length) throw new Error("The sheet has headings but no students.");
  if (rows.length > MAX_IMPORT) throw new Error(`The sheet has ${rows.length} students. Upload up to ${MAX_IMPORT} at a time.`);
  return rows;
}

/** Choose a sheet, check every row, then add the good ones to the registry. */
export default function StudentImport({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [update, setUpdate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ added: number; updated: number; skipped: number; errors: string[] } | null>(null);

  const choose = async (file?: File) => {
    if (!file) return;
    setError("");
    setRows(null);
    setFileName(file.name);
    try {
      setRows(await readSheet(file));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "This file could not be read.");
    }
  };
  const good = (rows ?? []).filter((r) => !r.error);
  const wrong = (rows ?? []).filter((r) => r.error);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      setResult(await staffFetch("teacher", "/api/students/bulk", "POST", { students: good.map((r) => r.value), updateExisting: update }));
      onDone();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Upload students">
      <div className="bg-white border border-gray-200 shadow-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 space-y-4 rounded-xl">
        <div className="flex items-center">
          <h2 className="text-lg font-semibold text-gray-900 flex-1">Upload students</h2>
          <Btn variant="ghost" onClick={onClose} aria-label="Close">
            <X size={16} />
          </Btn>
        </div>

        {result ? (
          <>
            <div className="text-sm text-gray-900 space-y-1">
              <p className="font-medium">
                {result.added} student{result.added === 1 ? "" : "s"} added{result.updated ? `, ${result.updated} updated` : ""}.
              </p>
              {result.skipped > 0 && <p className="text-gray-600">{result.skipped} already in the registry and left unchanged.</p>}
              {result.errors.length > 0 && <p className="text-red-600">Not added: {result.errors.slice(0, 10).join("; ")}</p>}
            </div>
            <div className="flex justify-end">
              <Btn variant="primary" onClick={onClose}>
                Done
              </Btn>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <Btn onClick={downloadTemplate}>
                <Download size={14} /> Download template
              </Btn>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-gray-300 hover:border-brand-600 hover:text-brand-600 rounded-lg cursor-pointer focus-within:outline-2 focus-within:outline-brand-500">
                <FileSpreadsheet size={14} /> {fileName || "Choose an Excel file"}
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  aria-label="Excel file"
                  className="sr-only"
                  onChange={(e) => {
                    choose(e.target.files?.[0]);
                    e.target.value = ""; // the same file can be chosen again after a correction
                  }}
                />
              </label>
            </div>
            <p className="text-xs text-gray-600">Fill in the template and choose it here. You see every row before anything is saved.</p>

            {rows && (
              <>
                <div className="flex gap-2 flex-wrap">
                  <Badge tone="green">{good.length} ready</Badge>
                  {wrong.length > 0 && <Badge tone="red">{wrong.length} to fix</Badge>}
                </div>
                <div className="border border-gray-200 rounded-lg overflow-auto max-h-72">
                  <table className="w-full text-left text-xs min-w-[640px]">
                    <thead className="sticky top-0 bg-gray-50 text-gray-600">
                      <tr>
                        {["Row", "Student ID", "Name", "Class", "Parent", "Problem"].map((h) => (
                          <th key={h} className="px-3 py-2 font-medium">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                      {[...wrong, ...good].slice(0, 200).map((r) => (
                        <tr key={r.line} className={r.error ? "bg-red-50" : ""}>
                          <td className="px-3 py-2 text-gray-500 tabular-nums">{r.line}</td>
                          <td className="px-3 py-2">{r.value.studentId}</td>
                          <td className="px-3 py-2">{r.value.name}</td>
                          <td className="px-3 py-2">{[r.value.grade, r.value.section].filter(Boolean).join(" · ")}</td>
                          <td className="px-3 py-2">{r.value.parentName}</td>
                          <td className="px-3 py-2 text-red-600">{r.error}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length > 200 && <p className="text-2xs text-gray-600">Showing the first 200 rows.</p>}
                {wrong.length > 0 && <p className="text-xs text-gray-600">Rows to fix are left out. Correct them in the sheet and choose it again.</p>}
                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input type="checkbox" checked={update} onChange={(e) => setUpdate(e.target.checked)} /> Update students who are already in the registry
                </label>
              </>
            )}
            {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <Btn onClick={onClose}>Cancel</Btn>
              <Btn variant="primary" onClick={save} disabled={busy || !good.length}>
                {busy && <Spinner size={14} />} Add {good.length || ""} student{good.length === 1 ? "" : "s"}
              </Btn>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
