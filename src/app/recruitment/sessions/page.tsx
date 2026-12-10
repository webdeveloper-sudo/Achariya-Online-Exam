"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Calendar, Search, RefreshCw, Trophy, Users, BarChart2,
  ArrowRight, Activity, FolderOpen
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";

export default function RecruiterSessionsPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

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
    fetchSessions();
  }, [token]);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/recruitment/sessions", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSessions(data.sessions || []);
      }
    } catch (err) {
      console.error("Error loading recruiter sessions:", err);
    } finally {
      setLoading(false);
    }
  };

  const filtered = sessions.filter((s) =>
    s.assessment.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (s.assessment.position || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.token.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalSessions = sessions.length;
  const totalCandidates = sessions.reduce((acc, curr) => acc + curr.stats.participantCount, 0);
  const avgTurnout = totalSessions > 0 ? (totalCandidates / totalSessions).toFixed(1) : "0";

  const completedSessions = sessions.filter((s) => s.status === "COMPLETED");
  const overallAvgScore = completedSessions.length > 0
    ? (completedSessions.reduce((acc, curr) => acc + curr.stats.avgScore, 0) / completedSessions.length).toFixed(1)
    : "0";

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-gray-900">Sessions Conducted</h2>
          <p className="text-sm text-gray-500 mt-1">
            Browse and audit all real-time candidate examination rooms initiated under your account.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="relative flex-1 md:w-72">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by exam title, position, token..."
              className="w-full bg-white border border-gray-300 pl-9 pr-4 py-2.5 text-xs focus:border-brand-600 outline-none transition-all placeholder:text-gray-500 text-gray-900 shadow-sm rounded-lg"
            />
          </div>
          <button
            onClick={fetchSessions}
            className="p-2.5 bg-white border border-gray-300 text-gray-500 hover:text-gray-900 hover:bg-gray-50 transition-colors shadow-sm rounded-lg"
          >
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {/* Aggregate Metric widgets */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <span className="text-2xs font-medium text-gray-500">Total Rooms Run</span>
            <Activity size={18} className="text-brand-600" />
          </div>
          <p className="text-4xl font-semibold text-gray-900">{loading ? "—" : totalSessions}</p>
          <p className="text-2xs text-gray-500 mt-1">Conducted from Recruiter Console</p>
        </div>

        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <span className="text-2xs font-medium text-gray-500">Average Turnout</span>
            <Users size={18} className="text-brand-600" />
          </div>
          <p className="text-4xl font-semibold text-gray-900">{loading ? "—" : avgTurnout}</p>
          <p className="text-2xs text-gray-500 mt-1">Candidates per session</p>
        </div>

        <div className="bg-white border border-gray-200 p-6 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-4">
            <span className="text-2xs font-medium text-gray-500">Benchmark Avg Score</span>
            <Trophy size={18} className="text-emerald-600" />
          </div>
          <p className="text-4xl font-semibold text-emerald-600">{loading ? "—" : `${overallAvgScore} Qs`}</p>
          <p className="text-2xs text-gray-500 mt-1">Across all completed candidate sessions</p>
        </div>
      </div>

      {loading ? (
        <Loader variant="card" message="Loading candidate sessions..." className="min-h-[250px]" />
      ) : filtered.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 h-80 flex flex-col items-center justify-center gap-3 text-gray-500 rounded-lg">
          <Calendar size={40} className="text-gray-300" />
          <p className="font-medium text-sm">
            {searchQuery ? "No conducted rooms match your search" : "No live session history found"}
          </p>
          <p className="text-xs text-gray-500 max-w-sm text-center leading-relaxed">
            Invite candidates in real-time by going to the <Link href="/recruitment/assessments" className="text-brand-600 font-medium hover:underline">Assessments Repository</Link> and clicking &quot;Host Live&quot; on any paper!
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
              <div key={session.id} className="bg-white border border-gray-200 p-6 hover:border-brand-300 hover:shadow-md transition-all shadow-sm flex flex-col justify-between min-h-[240px] rounded-xl">
                <div>
                  {/* Status and timestamp */}
                  <div className="flex items-center justify-between mb-4">
                    <span className={`text-2xs font-medium px-2.5 py-0.5 border rounded-sm ${
                      session.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600 border-emerald-200" :
                      session.status === "ACTIVE" ? "bg-brand-50 text-brand-600 border-brand-200" :
                      "bg-gray-100 text-gray-500 border-gray-200"
                    }`}>
                      <span className="status-text">{session.status}</span>
                    </span>
                    <span className="text-2xs text-gray-500">{formattedTime}</span>
                  </div>

                  {/* Title & metadata */}
                  <h4 className="font-semibold text-base text-gray-900 leading-tight mb-1 line-clamp-1">{session.assessment.title}</h4>
                  <p className="text-xs text-gray-500 mb-2">Position: <span className="font-medium text-gray-700">{session.assessment.position}</span></p>
                  <p className="text-2xs text-gray-500 line-clamp-1">{session.assessment.recruitmentFor}</p>
                </div>

                {/* Score Stats / metrics list */}
                <div className="grid grid-cols-3 gap-2 py-3 border-t border-b border-gray-100 my-4 bg-gray-50 px-3 text-center">
                  <div>
                    <span className="text-2xs font-medium text-gray-500 block">Applicants</span>
                    <span className="text-sm font-semibold text-gray-700 mt-0.5 block">{session.stats.participantCount}</span>
                  </div>
                  <div>
                    <span className="text-2xs font-medium text-gray-500 block">Average</span>
                    <span className="text-sm font-semibold text-brand-600 mt-0.5 block">
                      {session.status === "COMPLETED" ? `${session.stats.avgScore}/${totalQ}` : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-2xs font-medium text-gray-500 block">Top Score</span>
                    <span className="text-sm font-semibold text-emerald-600 mt-0.5 block">
                      {session.status === "COMPLETED" ? `${session.stats.highScore}/${totalQ}` : "—"}
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex gap-2">
                  <Link
                    href={`/recruitment/sessions/${session.id}`}
                    className="flex-1 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 px-3 py-2.5 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm rounded-xl"
                  >
                    Open Roster Report <ArrowRight size={12} />
                  </Link>

                  {session.status === "ACTIVE" && (
                    <Link
                      href={`/live/recruitment/${session.token}/host`}
                      className="bg-brand-600 hover:bg-brand-700 text-white px-3 py-2.5 text-2xs font-medium text-center transition-all flex items-center justify-center gap-1 cursor-pointer rounded-lg"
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
