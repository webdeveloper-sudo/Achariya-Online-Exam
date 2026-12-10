"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Globe, Lock, FolderOpen, Search, RefreshCw, Plus, Trash2, Clock, BookOpen, Play, Award, School
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";

export default function RecruiterAssessmentsPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [myAssessments, setMyAssessments] = useState<any[]>([]);
  const [publicAssessments, setPublicAssessments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"mine" | "public">("mine");
  const [searchQuery, setSearchQuery] = useState("");
  const [deleting, setDeleting] = useState<string | null>(null);
  const [hosting, setHosting] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("recruiterToken");
    const u = localStorage.getItem("recruiterUser");
    if (!t || !u) {
      router.push("/admin");
      return;
    }
    setToken(t);
  }, [router]);

  useEffect(() => {
    if (!token) return;
    fetchAssessments();
  }, [token]);

  const fetchAssessments = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/recruitment/assessment", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setMyAssessments(data.myAssessments || []);
        setPublicAssessments(data.publicAssessments || []);
      }
    } catch (err) {
      console.error("Error fetching recruiter assessments:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Permanently delete this recruitment assessment template?")) return;
    setDeleting(id);
    try {
      const res = await fetch(`/api/recruitment/assessment/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchAssessments();
      } else {
        const d = await res.json();
        alert(d.message || "Failed to delete assessment.");
      }
    } catch (err: any) {
      alert("Network error: " + err.message);
    } finally {
      setDeleting(null);
    }
  };

  const handleHostAssessment = async (id: string) => {
    if (!token || !id) return;
    setHosting(id);
    try {
      const res = await fetch("/api/recruitment/live/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ assessmentId: id }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        // Redirect to recruiter active monitoring room
        router.push(`/live/recruitment/${data.token}/host`);
      } else {
        alert(data.message || "Failed to launch live recruitment session.");
      }
    } catch (err) {
      console.error("Error creating live recruitment session", err);
      alert("Something went wrong. Please check your internet connection.");
    } finally {
      setHosting(null);
    }
  };

  const displayList = (activeTab === "mine" ? myAssessments : publicAssessments).filter((a) =>
    a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.position.toLowerCase().includes(searchQuery.toLowerCase()) ||
    a.recruitmentFor.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-gray-900">Recruitment Templates Repository</h2>
          <p className="text-sm text-gray-500 mt-1">
            Access your saved candidate assessments or explore templates shared across recruiters.
          </p>
        </div>
        <Link
          href="/recruitment/generate"
          className="bg-brand-600 hover:bg-brand-700 border border-brand-600 hover:border-brand-700 text-white px-5 py-3 font-medium text-xs flex items-center gap-2 transition-all shadow-sm shrink-0 cursor-pointer rounded-xl"
        >
          <Plus size={14} /> New Assessment
        </Link>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
        <div className="flex bg-gray-100 border border-gray-200 p-1 gap-1 rounded-lg">
          <button
            onClick={() => setActiveTab("mine")}
            className={`px-5 py-2 text-xs font-medium transition-all cursor-pointer rounded-lg ${
              activeTab === "mine" ? "bg-brand-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-900"
            }`}
          >
            My Templates ({myAssessments.length})
          </button>
          <button
            onClick={() => setActiveTab("public")}
            className={`px-5 py-2 text-xs font-medium transition-all cursor-pointer rounded-lg ${
              activeTab === "public" ? "bg-brand-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-900"
            }`}
          >
            Public Pools ({publicAssessments.length})
          </button>
        </div>

        <div className="flex items-center gap-3 flex-1 max-w-sm">
          <div className="flex-1 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, role or school..."
              className="w-full bg-white border border-gray-300 pl-9 pr-4 py-2.5 text-xs focus:border-brand-600 outline-none text-gray-900 placeholder-gray-400 rounded-lg"
            />
          </div>
          <button onClick={fetchAssessments} className="p-2.5 bg-white border border-gray-300 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer rounded-lg">
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {loading ? (
        <Loader variant="card" message="Loading recruitment templates..." className="min-h-[250px]" />
      ) : displayList.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 h-64 flex flex-col items-center justify-center gap-3 text-gray-500 shadow-sm rounded-xl">
          <FolderOpen size={40} className="text-gray-300" />
          <p className="font-medium text-gray-600">
            {searchQuery ? "No results match your search" : activeTab === "mine" ? "No assessments saved yet" : "No public templates available"}
          </p>
          {activeTab === "mine" && !searchQuery && (
            <Link href="/recruitment/generate" className="text-xs font-medium text-brand-600 hover:underline">
              Generate your first recruitment assessment →
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {displayList.map((a) => {
            const qs = Array.isArray(a.questions) ? a.questions : JSON.parse(a.questions || "[]");
            return (
              <div key={a.id} className="bg-white border border-gray-200 p-6 relative overflow-hidden hover:border-gray-200 transition-all shadow-sm group flex flex-col justify-between rounded-xl">
                
                <div>
                  {/* Badge */}
                  <div className="flex items-center justify-between mb-4">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 text-2xs font-medium rounded-sm ${
                      a.isPublic ? "bg-brand-50 text-brand-600 border border-brand-200" : "bg-gray-100 text-gray-500 border border-gray-200"
                    }`}>
                      {a.isPublic ? <Globe size={9} /> : <Lock size={9} />}
                      {a.isPublic ? "Public" : "Private"}
                    </span>
                    <span className="text-2xs text-gray-500">{new Date(a.createdAt).toLocaleDateString()}</span>
                  </div>

                  {/* Title */}
                  <h4 className="font-semibold text-base text-gray-900 leading-tight mb-2 line-clamp-2">{a.title}</h4>
                  
                  {/* Targeted role & school metadata */}
                  <div className="space-y-1.5 mb-4">
                    <p className="text-xs text-brand-600 font-medium flex items-center gap-1.5">
                      <Award size={13} className="shrink-0" />
                      <span>Role: {a.position}</span>
                    </p>
                    <p className="text-xs text-gray-500 flex items-start gap-1.5">
                      <School size={13} className="shrink-0 mt-0.5" />
                      <span className="line-clamp-2">Target: {a.recruitmentFor}</span>
                    </p>
                  </div>
                </div>

                <div>
                  {/* Meta details */}
                  <div className="flex items-center gap-4 text-2xs text-gray-500 mb-5 border-t border-gray-200 pt-3">
                    <span className="flex items-center gap-1"><BookOpen size={10} />{qs.length} Questions</span>
                    <span className="flex items-center gap-1"><Clock size={10} />{a.duration} mins</span>
                    <span className="text-2xs px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-sm">{a.teaching}</span>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleHostAssessment(a.id)}
                      disabled={hosting !== null}
                      className="flex-1 bg-brand-600 hover:bg-brand-700 border border-brand-600 hover:border-brand-700 text-white px-3 py-2 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-sm rounded-lg"
                    >
                      {hosting === a.id ? (
                        <Spinner size={11} />
                      ) : (
                        <Play size={11} />
                      )}
                      {hosting === a.id ? "Launching..." : "Host Live Room"}
                    </button>

                    <Link
                      href={`/recruitment/assessments/${a.id}`}
                      className="p-2.5 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 transition-all flex items-center justify-center cursor-pointer shadow-sm rounded-xl"
                      title="View & Edit Details"
                    >
                      <FolderOpen size={13} />
                    </Link>

                    {activeTab === "mine" && (
                      <button
                        onClick={() => handleDelete(a.id)}
                        disabled={deleting === a.id}
                        className="p-2.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 transition-all disabled:opacity-50 cursor-pointer shadow-sm rounded-lg"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
