"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar, Search, RefreshCw, Trophy, Users, Activity, ArrowRight
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import { AudienceBadge, AudienceTabs, audienceOf, useAudienceTab } from "@/components/director/Audience";

export default function DirectorSessionsPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [tab, setTab] = useAudienceTab();

  useEffect(() => {
    const t = localStorage.getItem("directorToken");
    const u = localStorage.getItem("directorUser");
    if (!t || !u) {
      router.push("/admin");
      return;
    }
    setToken(t);
  }, [router]);

  useEffect(() => {
    if (!token) return;
    fetchSessions();
  }, [token]);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/director/sessions", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSessions(data.sessions || []);
      }
    } catch (err) {
      console.error("Error loading director sessions:", err);
    } finally {
      setLoading(false);
    }
  };

  // Sessions of the selected Teachers / Students tab; the stats below cover this tab only.
  const counts = {
    teachers: sessions.filter((s) => audienceOf(s.audience) === "teachers").length,
    students: sessions.filter((s) => audienceOf(s.audience) === "students").length,
  };
  const tabSessions = sessions.filter((s) => audienceOf(s.audience) === tab);
  const filtered = tabSessions.filter((s) =>
    s.assessment.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.assessment.position || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.token.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalSessions = tabSessions.length;
  const totalTeachers = tabSessions.reduce((acc, curr) => acc + curr.stats.participantCount, 0);
  const avgTurnout = totalSessions > 0 ? (totalTeachers / totalSessions).toFixed(1) : "0";

  const completedSessions = tabSessions.filter((s) => s.status === "COMPLETED");
  const overallAvgScore = completedSessions.length > 0
    ? (completedSessions.reduce((acc, curr) => acc + curr.stats.avgScore, 0) / completedSessions.length).toFixed(1)
    : "0";

  return (
    <div className="p-8 container mx-auto space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-gray-900">Sessions Conducted</h2>
          <p className="text-sm text-gray-500 mt-1">
            Browse and audit the live {tab === "students" ? "student" : "teacher"} examination rooms started under your account.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by exam title, focus, token..."
              className="w-full bg-white border border-gray-300 pl-9 pr-4 py-2.5 text-xs focus:border-brand-600 outline-none transition-all placeholder:text-gray-500 text-gray-900 shadow-sm rounded-lg"
            />
          </div>
          <button
            onClick={fetchSessions}
            className="p-2.5 bg-white border border-gray-300 text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors shadow-sm cursor-pointer rounded-lg"
          >
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      <AudienceTabs value={tab} onChange={setTab} counts={counts} />

      {/* Aggregate Metric widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-2xs font-medium text-gray-500">Total Rooms Run</span>
            <Activity size={18} className="text-brand-600" />
          </div>
          <p className="text-4xl font-semibold text-gray-900">{loading ? "—" : totalSessions}</p>
          <p className="text-2xs text-gray-500 mt-1">Conducted from Director Console</p>
        </div>

        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-2xs font-medium text-gray-500">Average Turnout</span>
            <Users size={18} className="text-brand-600" />
          </div>
          <p className="text-4xl font-semibold text-gray-900">{loading ? "—" : avgTurnout}</p>
          <p className="text-2xs text-gray-500 mt-1">{tab === "students" ? "Students" : "Teachers"} per session</p>
        </div>

        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-2xs font-medium text-gray-500">Benchmark Avg Score</span>
            <Trophy size={18} className="text-emerald-600" />
          </div>
          <p className="text-4xl font-semibold text-emerald-600">{loading ? "—" : `${overallAvgScore} Qs`}</p>
          <p className="text-2xs text-gray-500 mt-1">Across all completed {tab === "students" ? "student" : "teacher"} sessions</p>
        </div>
      </div>

      {/* Sessions list */}
      {loading ? (
        <Loader variant="card" message="Loading evaluation sessions..." className="min-h-[240px]" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 h-80 flex flex-col items-center justify-center gap-3 text-gray-500 rounded-lg">
          <Calendar size={40} className="text-gray-300" />
          <p className="font-medium text-sm">
            {searchQuery ? "No conducted rooms match your search" : "No live session history found"}
          </p>
          <p className="text-xs text-gray-500 max-w-sm text-center leading-relaxed">
            Invite {tab} in real time by going to the <Link href="/director/assessments" className="text-brand-600 font-medium hover:underline">Assessments Repository</Link> and clicking &quot;Host Live&quot; on any paper!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((session) => {
            const formattedTime = new Date(session.createdAt).toLocaleString(undefined, {
              dateStyle: "medium",
              timeStyle: "short",
            });
            const totalQ = session.assessment.totalQuestions;

            return (
              <div 
                key={session.id} 
                className={`group relative bg-white border border-gray-200 p-6 hover:border-brand-500 transition-all duration-300 flex flex-col justify-between min-h-[250px] rounded-xl ${
                  session.status === "ACTIVE" ? "border-brand-400" : "shadow-sm hover:shadow-md"
                }`}
              >

                <div>
                  {/* Status and timestamp */}
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <span className={`inline-flex items-center gap-1.5 text-2xs font-medium px-2.5 py-0.5 border rounded-sm ${
                      session.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600 border-emerald-200" :
                      session.status === "ACTIVE" ? "bg-brand-50 text-brand-600 border-brand-200" :
                      "bg-gray-100 text-gray-500 border-gray-200"
                    }`}>
                      {session.status === "ACTIVE" && (
                        <span className="relative flex h-1.5 w-1.5 shrink-0">
                          <span className="animate-pulse absolute inline-flex h-full w-full rounded-full bg-brand-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-brand-600"></span>
                        </span>
                      )}
                      <span className="status-text">{session.status}</span>
                    </span>
                    <AudienceBadge audience={session.audience} />
                    <span className="text-2xs text-gray-500 font-medium flex items-center gap-1">
                      <Calendar size={11} />
                      {formattedTime}
                    </span>
                  </div>

                  {/* Title & metadata */}
                  <h4 className="font-semibold text-base text-gray-900 group-hover:text-brand-600 transition-colors leading-tight mb-2 line-clamp-1">{session.assessment.title}</h4>
                  
                  <div className="space-y-1 mb-3">
                    <p className="text-xs text-gray-600 flex items-center gap-1.5">
                      <span className="text-2xs font-medium text-gray-500">Focus:</span>
                      <span className="font-medium text-gray-700">{session.assessment.position}</span>
                    </p>
                    <p className="text-2xs text-gray-500 font-medium line-clamp-1">{session.assessment.recruitmentFor}</p>
                  </div>
                </div>

                {/* Score Stats */}
                <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-gray-100 my-4 bg-gray-50 px-2 text-center">
                  <div className="space-y-0.5">
                    <span className="text-2xs font-medium text-gray-500 block">{tab === "students" ? "Students" : "Teachers"}</span>
                    <span className="text-sm font-semibold text-gray-800 flex items-center justify-center gap-1">
                      <Users size={12} className="text-gray-500" />
                      {session.stats.participantCount}
                    </span>
                  </div>
                  <div className="space-y-0.5 border-l border-gray-200">
                    <span className="text-2xs font-medium text-gray-500 block">Average</span>
                    <span className="text-sm font-semibold text-brand-600 block">
                      {session.status === "COMPLETED" ? `${session.stats.avgScore}/${totalQ}` : "—"}
                    </span>
                  </div>
                  <div className="space-y-0.5 border-l border-gray-200">
                    <span className="text-2xs font-medium text-gray-500 block">Top Score</span>
                    <span className="text-sm font-semibold text-emerald-600 flex items-center justify-center gap-1">
                      <Trophy size={11} className="text-emerald-500" />
                      {session.status === "COMPLETED" ? `${session.stats.highScore}/${totalQ}` : "—"}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Link
                    href={`/director/sessions/${session.id}`}
                    className="flex-1 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 px-3 py-2.5 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm group-hover:border-brand-500/30 rounded-xl"
                  >
                    <span>Open Roster Report</span>
                    <ArrowRight size={12} className="transition-transform group-hover:translate-x-1" />
                  </Link>

                  {session.status === "ACTIVE" && (
                    <Link
                      href={`/live/director/${session.token}/host`}
                      className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1 cursor-pointer shrink-0 shadow-sm rounded-xl"
                    >
                      Connect Room
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
