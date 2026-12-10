"use client";
import { ADMIN_PAGES, ALL_ADMIN_PAGES, type AdminPage } from "@/lib/admin-pages";

/** Tick the admin pages a person can open. */
export function PageAccess({ value, onChange }: { value: AdminPage[]; onChange: (v: AdminPage[]) => void }) {
  const groups = [...new Set(ADMIN_PAGES.map((p) => p.group))];
  const all = value.length === ALL_ADMIN_PAGES.length;
  return (
    <fieldset className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <legend className="text-xs font-medium text-gray-700">Admin pages they can open</legend>
        <button type="button" onClick={() => onChange(all ? [] : [...ALL_ADMIN_PAGES])} className="text-xs font-medium text-brand-600 hover:underline cursor-pointer">
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {groups.map((g) => (
          <div key={g} className="space-y-2">
            <p className="text-2xs font-medium text-gray-500">{g}</p>
            {ADMIN_PAGES.filter((p) => p.group === g).map((p) => {
              const on = value.includes(p.id);
              return (
                <label key={p.id} className={`flex items-start gap-3 border p-3 cursor-pointer transition-colors rounded-lg ${on ? "border-brand-600 bg-brand-50/60" : "border-gray-200 bg-white hover:border-gray-300"}`}>
                  <input type="checkbox" checked={on} onChange={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])} className="mt-0.5 accent-brand-600" />
                  <span>
                    <span className="block text-xs font-medium text-gray-900">{p.label}</span>
                    <span className="block text-2xs text-gray-500">{p.hint}</span>
                  </span>
                </label>
              );
            })}
          </div>
        ))}
      </div>
      <p className="text-2xs text-gray-500">Director pages can&apos;t be shared. Only the director can open every page.</p>
    </fieldset>
  );
}
