"use client";

import { useState, useEffect, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search, RefreshCw, FolderOpen, AlertTriangle, ShieldCheck, ShieldAlert,
  Mail, Phone, Award, Users, BarChart2, ChevronDown, ChevronUp,
  CheckCircle2, Clock, BookOpen
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";

export default function RecruiterCandidatesPage() {
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedEmail, setExpandedEmail] = useState<string | null>(null);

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
    fetchCandidates();
  }, [token]);

  const fetchCandidates = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/recruitment/candidates", {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setCandidates(data.candidates || []);
      }
    } catch (err) {
      console.error("Error loading candidate registry:", err);
    } finally {
      setLoading(false);
    }
  };

  const filteredCandidates = candidates.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      (c.phone || "").includes(q) ||
      (c.latestPosition || "").toLowerCase().includes(q) ||
      (c.qualification || "").toLowerCase().includes(q)
    );
  });

  const totalCandidates = candidates.length;
  const totalAttempts = candidates.reduce((acc, c) => acc + c.assessmentCount, 0);
  const disqualifiedCount = candidates.filter((c) => c.hasTerminated).length;
  const completedCount = candidates.filter((c) => c.latestCompletedAt && !c.hasTerminated).length;

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-semibold text-gray-900">Candidate Registry</h2>
          <p className="text-sm text-gray-500 mt-1">
            Centralised registry of all unique applicants who participated in your assessments — deduplicated by email and mobile.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full md:max-w-sm">
          <div className="flex-1 relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, mobile, position..."
              className="w-full bg-white border border-gray-300 pl-9 pr-4 py-2.5 text-xs focus:border-brand-600 outline-none text-gray-900 placeholder-gray-400 shadow-sm rounded-lg"
            />
          </div>
          <button
            onClick={fetchCandidates}
            className="p-2.5 bg-white border border-gray-300 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer shadow-sm rounded-lg"
          >
            {loading ? <Spinner size={14} /> : <RefreshCw size={14} />}
          </button>
        </div>
      </div>

      {/* Summary stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-2xs font-medium text-gray-500">Unique Candidates</span>
            <Users size={16} className="text-brand-600" />
          </div>
          <p className="text-3xl font-semibold text-gray-900">{loading ? "—" : totalCandidates}</p>
          <p className="text-2xs text-gray-500 mt-1">In registry</p>
        </div>
        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-2xs font-medium text-gray-500">Total Attempts</span>
            <BookOpen size={16} className="text-brand-600" />
          </div>
          <p className="text-3xl font-semibold text-brand-600">{loading ? "—" : totalAttempts}</p>
          <p className="text-2xs text-gray-500 mt-1">Across all assessments</p>
        </div>
        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-2xs font-medium text-gray-500">Completed</span>
            <CheckCircle2 size={16} className="text-emerald-600" />
          </div>
          <p className="text-3xl font-semibold text-emerald-600">{loading ? "—" : completedCount}</p>
          <p className="text-2xs text-gray-500 mt-1">Fully submitted</p>
        </div>
        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center justify-between mb-2">
            <span className="text-2xs font-medium text-gray-500">Disqualified</span>
            <ShieldAlert size={16} className="text-red-600" />
          </div>
          <p className="text-3xl font-semibold text-red-600">{loading ? "—" : disqualifiedCount}</p>
          <p className="text-2xs text-gray-500 mt-1">Tab-violation lockouts</p>
        </div>
      </div>

      {loading ? (
        <Loader variant="card" message="Loading candidate registry..." className="min-h-[400px]" />
      ) : filteredCandidates.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 h-80 flex flex-col items-center justify-center gap-3 text-gray-500 shadow-sm rounded-xl">
          <FolderOpen size={44} className="text-gray-300" />
          <p className="font-medium text-sm text-gray-600">
            {searchQuery ? "No candidates match your search" : "No candidates have registered yet"}
          </p>
          <p className="text-xs text-gray-500 max-w-xs text-center leading-relaxed">
            Candidates appear here once they join a live recruitment session for any of your assessments.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 overflow-hidden shadow-sm rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-medium text-2xs">
                  <th className="px-6 py-4">Candidate Details</th>
                  <th className="px-6 py-4">Experience &amp; Qualifications</th>
                  <th className="px-6 py-4 text-center">Assessments Taken</th>
                  <th className="px-6 py-4">Latest Position Applied</th>
                  <th className="px-6 py-4">Latest Score</th>
                  <th className="px-6 py-4">Integrity Flag</th>
                  <th className="px-6 py-4 text-center w-32">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCandidates.map((c) => {
                  const isExpanded = expandedEmail === c.email;
                  const latestPercentage =
                    c.latestScore !== null && c.latestTotalQuestions
                      ? Math.round((c.latestScore / c.latestTotalQuestions) * 100)
                      : null;

                  return (
                    <Fragment key={c.email}>
                      <tr className="hover:bg-gray-50 transition-all border-b border-gray-100">
                        {/* Name, email, phone */}
                        <td className="px-6 py-4 space-y-1 max-w-[200px]">
                          <Link
                            href={`/recruitment/candidates/${encodeURIComponent(c.email)}`}
                            className="font-semibold text-sm text-gray-900 hover:text-brand-600 hover:underline transition-colors cursor-pointer block"
                          >
                            {c.name}
                          </Link>
                          <p className="text-2xs text-gray-500 flex items-center gap-1.5">
                            <Mail size={11} className="shrink-0" />
                            <span className="truncate">{c.email}</span>
                          </p>
                          <p className="text-2xs text-gray-500 flex items-center gap-1.5">
                            <Phone size={11} className="shrink-0" />
                            <span>{c.phone}</span>
                          </p>
                        </td>

                        {/* Qualifications */}
                        <td className="px-6 py-4 space-y-1">
                          <p className="font-medium text-gray-700">{c.qualification || "Not Specified"}</p>
                          <p className="text-2xs text-gray-500 flex items-center gap-1">
                            <Award size={11} className="text-brand-600 shrink-0" />
                            <span>{c.experience || "No experience reported"}</span>
                          </p>
                        </td>

                        {/* Assessments count badge */}
                        <td className="px-6 py-4 text-center">
                          <div className="inline-flex flex-col items-center gap-1">
                            <span className="text-2xl font-semibold text-brand-600">{c.assessmentCount}</span>
                            <span className="text-2xs font-medium text-gray-500">
                              {c.assessmentCount === 1 ? "attempt" : "attempts"}
                            </span>
                          </div>
                        </td>

                        {/* Latest position */}
                        <td className="px-6 py-4 space-y-1 max-w-[180px]">
                          <p className="font-medium text-gray-700 truncate">{c.latestPosition || "N/A"}</p>
                          <p className="text-2xs text-gray-500 truncate">{c.latestRecruitmentFor || ""}</p>
                        </td>

                        {/* Latest score */}
                        <td className="px-6 py-4">
                          {c.hasTerminated ? (
                            <span className="font-medium text-red-600 text-xs">Disqualified</span>
                          ) : c.latestScore !== null && c.latestTotalQuestions ? (
                            <div className="space-y-1">
                              <p className="font-semibold text-sm text-emerald-600">{latestPercentage}%</p>
                              <p className="text-2xs text-gray-500 font-medium">{c.latestScore} / {c.latestTotalQuestions} Marks</p>
                            </div>
                          ) : c.latestCompletedAt === null ? (
                            <span className="text-amber-600 font-medium text-xs">Not Submitted</span>
                          ) : (
                            <span className="text-gray-500 text-xs">N/A</span>
                          )}
                        </td>

                        {/* Integrity status */}
                        <td className="px-6 py-4">
                          {c.hasTerminated ? (
                            <div className="flex items-center gap-1.5 text-red-600 font-medium">
                              <ShieldAlert size={13} className="shrink-0" />
                              <span className="text-xs">Disqualified</span>
                            </div>
                          ) : c.tabSwitches > 0 ? (
                            <div className="flex items-center gap-1.5 text-amber-600 font-medium">
                              <AlertTriangle size={13} className="shrink-0" />
                              <span className="text-xs">{c.tabSwitches} Warning{c.tabSwitches > 1 ? "s" : ""}</span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 text-emerald-600 font-medium">
                              <ShieldCheck size={13} className="shrink-0" />
                              <span className="text-xs">Clean Record</span>
                            </div>
                          )}
                        </td>

                        {/* Actions */}
                        <td className="px-6 py-4 text-center">
                          <div className="flex flex-col items-center gap-2">
                            <Link
                              href={`/recruitment/candidates/${encodeURIComponent(c.email)}`}
                              className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 border border-brand-600 text-white font-medium text-2xs transition-all cursor-pointer shadow-sm rounded-xl"
                            >
                              Full Profile
                            </Link>
                            {c.assessmentCount > 1 && (
                              <button
                                onClick={() => setExpandedEmail(isExpanded ? null : c.email)}
                                className="p-1.5 bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 text-gray-500 transition-all flex items-center gap-1 font-medium text-2xs mx-auto cursor-pointer rounded-lg"
                              >
                                <span>{isExpanded ? "Collapse" : `All ${c.assessmentCount} Attempts`}</span>
                                {isExpanded ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expanded: Attempt history */}
                      {isExpanded && c.attempts && (
                        <tr className="bg-gray-50">
                          <td colSpan={7} className="px-8 py-6 border-t border-b border-gray-100">
                            <div className="space-y-3 animate-in slide-in-from-top-2 duration-200">
                              <h5 className="font-semibold text-xs text-gray-500 mb-2">
                                Assessment Attempt History — {c.name}
                              </h5>
                              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                {c.attempts.map((attempt: any, aIdx: number) => {
                                  const aPct = attempt.score !== null && attempt.totalQuestions
                                    ? Math.round((attempt.score / attempt.totalQuestions) * 100)
                                    : null;
                                  return (
                                    <div key={attempt.id || aIdx} className="bg-white border border-gray-200 p-4 space-y-2 shadow-sm rounded-xl">
                                      <div className="flex items-center justify-between">
                                        <span className="text-2xs font-medium text-gray-500">Attempt #{aIdx + 1}</span>
                                        <span className={`text-2xs font-medium px-2 py-0.5 border rounded-sm ${
                                          attempt.terminated ? "bg-red-50 text-red-600 border-red-200" :
                                          attempt.completedAt ? "bg-emerald-50 text-emerald-600 border-emerald-200" :
                                          "bg-amber-50 text-amber-600 border-amber-200"
                                        }`}>
                                          {attempt.terminated ? "Disqualified" : attempt.completedAt ? "Completed" : "Incomplete"}
                                        </span>
                                      </div>
                                      <p className="font-medium text-gray-800 text-xs truncate">{attempt.assessmentTitle || "Hiring Exam"}</p>
                                      <p className="text-2xs text-gray-500">Position: <span className="font-medium text-gray-600">{attempt.position || "N/A"}</span></p>
                                      <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                                        <span className="text-2xs text-gray-500">
                                          {attempt.completedAt ? new Date(attempt.completedAt).toLocaleDateString() : attempt.joinedAt ? new Date(attempt.joinedAt).toLocaleDateString() : "—"}
                                        </span>
                                        <span className={`font-semibold text-sm ${attempt.terminated ? "text-red-600" : aPct !== null ? (aPct >= 60 ? "text-emerald-600" : "text-amber-600") : "text-gray-500"}`}>
                                          {attempt.terminated ? "DQ" : aPct !== null ? `${aPct}%` : "—"}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
