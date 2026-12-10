"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Copy, FolderOpen, Search, RefreshCw, Plus, Trash2, Clock, BookOpen, Play
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import { SharingBadge } from "@/components/CampusFields";

const TABS = [
  { id: "mine", label: "My Assessments", key: "myAssessments", empty: "No assessments created yet" },
  { id: "school", label: "My School", key: "schoolAssessments", empty: "Nothing shared inside your school yet" },
  { id: "public", label: "Public Pool", key: "publicAssessments", empty: "No public assessments available" },
  { id: "director", label: "From the Director", key: "directorAssessments", empty: "The director has not shared any student papers with your school yet" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default function AssessmentsPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [lists, setLists] = useState<Partial<Record<Tab, any[]>>>({});
  const [copying, setCopying] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("mine");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [hosting, setHosting] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("teacherToken");
    const u = localStorage.getItem("teacherUser");
    if (!t || !u) { router.push("/admin"); return; }
    setToken(t);
  }, []);

  useEffect(() => {
    if (!token) return;
    fetchAssessments();
  }, [token]);

  const fetchAssessments = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/teacher/assessment", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setLists(Object.fromEntries(TABS.map((t) => [t.id, data[t.key] || []])));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Permanently delete this assessment?")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/teacher/assessment/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchAssessments();
      else { const d = await res.json(); alert(d.message || "Failed to delete."); }
    } catch (err: any) {
      alert(err.message);
    } finally {
      setDeleting(null);
    }
  };

  const handleHostAssessment = async (id: string) => {
    if (!token || !id) return;
    setHosting(id);
    try {
      const res = await fetch("/api/live/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ assessmentId: id }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        // Redirect to teacher control room
        router.push(`/live/${data.token}/host`);
      } else {
        alert(data.message || "Failed to create live session.");
      }
    } catch (err) {
      console.error("Error creating live session", err);
      alert("Something went wrong. Please check connection and try again.");
    } finally {
      setHosting(null);
    }
  };

  // Director papers are copied first; the copy can then be edited and hosted.
  const handleCopy = async (id: string) => {
    setCopying(id);
    try {
      const res = await fetch("/api/teacher/assessment/copy", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ id }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.message);
      router.push(`/teacher/assessments/${d.id}`);
    } catch (err: any) {
      alert(err.message || "Could not copy the assessment.");
      setCopying(null);
    }
  };

  const displayList = (lists[activeTab] || []).filter((a) =>
    [a.title, a.subject, a.position, a.department].some((t) => t?.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-gray-900">Assessments Repository</h2>
          <p className="text-sm text-gray-500 mt-1">
            Browse your saved question banks or discover public assessments from the school network.
          </p>
        </div>
        <Link
          href="/teacher/generate"
          className="bg-brand-600 hover:bg-brand-700 px-5 py-3 font-medium text-xs flex items-center gap-2 transition-all shadow-md shrink-0 text-white cursor-pointer rounded-xl"
        >
          <Plus size={14} /> New Assessment
        </Link>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
        <div className="flex flex-wrap bg-gray-100 border border-gray-200 p-1 gap-1 rounded-lg">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 text-xs font-medium transition-all cursor-pointer rounded-lg ${
                activeTab === t.id ? "bg-brand-600 text-white shadow-sm" : "text-gray-600 hover:text-gray-900"
              }`}
            >
              {t.label} ({lists[t.id]?.length ?? 0})
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3 flex-1 max-w-sm">
          <div className="flex-1 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title or subject..."
              className="w-full bg-white border border-gray-300 pl-9 pr-4 py-2.5 text-xs text-gray-900 focus:border-brand-600 outline-none rounded-lg"
            />
          </div>
          <button onClick={fetchAssessments} className="p-2.5 bg-white border border-gray-300 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer rounded-lg">
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {loading ? (
        <Loader variant="card" message="Loading assessments..." className="min-h-[250px]" />
      ) : displayList.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 h-64 flex flex-col items-center justify-center gap-3 text-gray-500 shadow-sm rounded-xl">
          <FolderOpen size={40} className="text-gray-500" />
          <p className="font-medium">
            {searchQuery ? "No results match your search" : TABS.find((t) => t.id === activeTab)!.empty}
          </p>
          {activeTab === "mine" && !searchQuery && (
            <Link href="/teacher/generate" className="text-xs font-medium text-brand-600 hover:underline">
              Generate your first assessment →
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {displayList.map((a) => {
            const qs = Array.isArray(a.questions) ? a.questions : JSON.parse(a.questions || "[]");
            return (
              <div key={a.id} className="bg-white border border-gray-200 p-6 relative overflow-hidden hover:border-brand-500/40 transition-all shadow-sm group flex flex-col rounded-xl">

                {/* Badge */}
                <div className="flex items-center justify-between mb-4">
                  <SharingBadge panel={activeTab === "director" ? "director" : "teacher"} assessment={a} />
                  <span className="text-2xs text-gray-500">{new Date(a.createdAt).toLocaleDateString()}</span>
                </div>

                {/* Title */}
                <h4 className="font-semibold text-base text-gray-900 leading-tight mb-1 line-clamp-2">{a.title}</h4>
                <p className="text-xs text-gray-500 mb-4">{a.subject ?? a.department} · {a.lesson ?? a.position}{activeTab !== "mine" && a.createdByTeacherName ? ` · by ${a.createdByTeacherName}` : ""}</p>

                {/* Meta */}
                <div className="flex items-center gap-4 text-2xs text-gray-500 mt-auto mb-5">
                  <span className="flex items-center gap-1"><BookOpen size={10} />{qs.length} Questions</span>
                  <span className="flex items-center gap-1"><Clock size={10} />{a.duration} mins</span>
                </div>

                {/* Actions */}
                {activeTab === "director" ? (
                  <button
                    onClick={() => handleCopy(a.id)}
                    disabled={copying !== null}
                    className="bg-brand-600 hover:bg-brand-700 border border-brand-600 text-white px-3 py-2 text-2xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm rounded-lg"
                  >
                    {copying === a.id ? <Spinner size={11} /> : <Copy size={11} />} Copy to my assessments
                  </button>
                ) : (
                <div className="flex gap-2">
                  <Link
                    href={`/teacher/assessments/${a.id}`}
                    className="flex-1 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 px-3 py-2 text-2xs font-medium text-center transition-all flex items-center justify-center cursor-pointer rounded-lg"
                  >
                    {activeTab === "mine" ? "View & Edit" : "View Questions"}
                  </Link>

                  <button
                    onClick={() => handleHostAssessment(a.id)}
                    disabled={hosting !== null}
                    className="flex-1 bg-brand-600 hover:bg-brand-700 border border-brand-600 text-white px-3 py-2 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm rounded-lg"
                  >
                    {hosting === a.id ? (
                      <Spinner size={11} />
                    ) : (
                      <Play size={11} />
                    )}
                    {hosting === a.id ? "Hosting..." : "Host Live"}
                  </button>

                  {activeTab === "mine" && (
                    <button
                      onClick={() => handleDelete(a.id)}
                      disabled={deleting === a.id}
                      className="p-2 bg-white hover:bg-red-50 border border-gray-300 hover:border-red-200 text-red-600 transition-all disabled:opacity-50 cursor-pointer rounded-lg"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
