"use client";

import { useState, useEffect, use, Fragment } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Calendar, Clock, Trophy, Users, BarChart2, ShieldAlert,
  ChevronDown, ChevronUp, AlertCircle, HelpCircle, Check, X, Shield, Mail, Phone, Award
} from "lucide-react";
import Loader from "@/components/Loader";

export default function RecruiterLiveSessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const unwrappedParams = use(params);
  const sessionId = unwrappedParams.id;
  const [token, setToken] = useState<string | null>(null);
  const [session, setSession] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("recruiterToken");
    if (!t) {
      router.push("/admin");
      return;
    }
    setToken(t);
  }, [router]);

  useEffect(() => {
    if (!token || !sessionId) return;
    fetchSessionDetails();
  }, [token, sessionId]);

  const fetchSessionDetails = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/recruitment/sessions/${sessionId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSession(data.session);
      } else {
        setError(data.message || "Failed to load session details");
      }
    } catch (err) {
      console.error("Error loading session report:", err);
      setError("Error connecting to server");
    } finally {
      setLoading(false);
    }
  };

  const toggleStudentExpand = (studentId: string) => {
    setExpandedStudentId(expandedStudentId === studentId ? null : studentId);
  };

  if (loading) {
    return <Loader variant="card" message="Compiling detailed session analytics..." className="min-h-[60vh]" />;
  }

  if (error || !session) {
    return (
      <div className="p-8 space-y-6 max-w-2xl mx-auto text-center">
        <div className="h-16 w-16 bg-red-50 border border-red-200 flex items-center justify-center text-red-600 mx-auto rounded-lg">
          <AlertCircle size={32} />
        </div>
        <h3 className="text-xl font-semibold text-gray-900">Analysis Compilation Failed</h3>
        <p className="text-gray-500 text-sm">{error || "The session report is unavailable or access was denied."}</p>
        <Link
          href="/recruitment/sessions"
          className="inline-flex items-center gap-2 bg-white border border-gray-300 px-6 py-3 hover:bg-gray-50 text-sm font-medium text-gray-700 shadow-sm transition-all rounded-xl"
        >
          <ArrowLeft size={16} /> Return to Conducted Rooms
        </Link>
      </div>
    );
  }

  const totalQuestions = session.assessment.totalQuestions;

  // Format Duration seconds
  const formatTime = (sec: number | null) => {
    if (sec === null || sec === undefined) return "N/A";
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    return mins > 0 ? `${mins}m ${remainder}s` : `${remainder}s`;
  };

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      {/* Back navigation & Header */}
      <div className="flex items-center gap-4">
        <Link
          href="/recruitment/sessions"
          className="p-3 bg-white border border-gray-200 hover:bg-gray-50 text-gray-500 hover:text-gray-900 transition-colors shadow-sm rounded-xl"
        >
          <ArrowLeft size={16} />
        </Link>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xs font-medium text-gray-500">Conducted Session Report</span>
            <span className={`text-2xs font-medium px-2 py-0.5 border rounded-sm ${
              session.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600 border-emerald-200" : "bg-brand-50 text-brand-600 border-brand-200"
            }`}>
              <span className="status-text">{session.status}</span>
            </span>
          </div>
          <h2 className="text-2xl font-semibold mt-1 text-gray-900">{session.assessment.title}</h2>
          <p className="text-xs text-gray-500 mt-1">
            Role: <span className="font-medium text-gray-700">{session.assessment.position}</span> · Institution: <span className="font-medium text-gray-700">{session.assessment.recruitmentFor}</span> · Room key: <span className="tabular-nums text-brand-600 font-medium">{session.token}</span>
          </p>
        </div>
      </div>

      {/* Overview Analytics Widgets */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center gap-3 text-brand-600 mb-3">
            <Users size={16} />
            <span className="text-2xs font-medium text-gray-500">Total Applicants</span>
          </div>
          <p className="text-3xl font-semibold text-gray-900">{session.stats.participantCount}</p>
          <p className="text-2xs text-gray-500 mt-1">Joined onboarding queue</p>
        </div>

        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center gap-3 text-brand-600 mb-3">
            <BarChart2 size={16} />
            <span className="text-2xs font-medium text-gray-500">Class Average</span>
          </div>
          <p className="text-3xl font-semibold text-brand-600">{session.stats.avgScore} <span className="text-xs text-gray-500 font-medium">/ {totalQuestions} Qs</span></p>
          <p className="text-2xs text-gray-500 mt-1">
            Accuracy: {totalQuestions > 0 ? ((session.stats.avgScore / totalQuestions) * 100).toFixed(0) : 0}%
          </p>
        </div>

        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center gap-3 text-emerald-600 mb-3">
            <Trophy size={16} />
            <span className="text-2xs font-medium text-gray-500">Highest Score</span>
          </div>
          <p className="text-3xl font-semibold text-emerald-600">{session.stats.highScore} <span className="text-xs text-gray-500 font-medium">/ {totalQuestions}</span></p>
          <p className="text-2xs text-gray-500 mt-1">Top candidate peak</p>
        </div>

        <div className="bg-white border border-gray-200 p-5 shadow-sm rounded-xl">
          <div className="flex items-center gap-3 text-red-600 mb-3">
            <ShieldAlert size={16} />
            <span className="text-2xs font-medium text-gray-500">Lowest Score</span>
          </div>
          <p className="text-3xl font-semibold text-red-600">{session.stats.lowScore} <span className="text-xs text-gray-500 font-medium">/ {totalQuestions}</span></p>
          <p className="text-2xs text-gray-500 mt-1">Lowest recorded grade</p>
        </div>
      </div>

      {/* Leaderboard & Detailed Candidate Log */}
      <div className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">Candidate Leaderboard &amp; Response Audit</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Audit candidate parameters, anti-cheat focuses, response sheets, and duration logs.
          </p>
        </div>

        {session.participants.length === 0 ? (
          <div className="bg-white border border-gray-200 p-12 text-center text-gray-500 shadow-sm rounded-xl">
            No candidates registered or joined this room.
          </div>
        ) : (
          <div className="bg-white border border-gray-200 overflow-hidden shadow-sm rounded-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-medium text-2xs">
                    <th className="px-6 py-4 text-center w-16">Rank</th>
                    <th className="px-6 py-4">Applicant details</th>
                    <th className="px-6 py-4">Qualifications &amp; Exp</th>
                    <th className="px-6 py-4">Duration Taken</th>
                    <th className="px-6 py-4">Integrity (Tab Warnings)</th>
                    <th className="px-6 py-4">Marks Earned</th>
                    <th className="px-6 py-4 text-center w-24">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {session.participants.map((p: any, idx: number) => {
                    const scorePercentage = totalQuestions > 0 && p.score !== null ? (p.score / totalQuestions) * 100 : 0;
                    const isExpanded = expandedStudentId === p.id;

                    const assessmentQuestions = session.assessment.questions
                      ? (typeof session.assessment.questions === "string"
                          ? JSON.parse(session.assessment.questions)
                          : session.assessment.questions)
                      : [];

                    const studentAnswers = p.answers
                      ? (typeof p.answers === "string"
                          ? JSON.parse(p.answers)
                          : p.answers)
                      : {};

                    const answersArray = Array.isArray(assessmentQuestions)
                      ? assessmentQuestions.map((q: any, qIdx: number) => {
                          const studentAnswer = studentAnswers[q.id] || "No Answer";
                          const isCorrect = studentAnswer === q.correctAnswer;
                          return {
                            questionIndex: qIdx,
                            questionText: q.question,
                            studentAnswer,
                            correctAnswer: q.correctAnswer,
                            isCorrect,
                          };
                        })
                      : [];

                    const barColor = p.terminated ? "bg-red-500" :
                                     scorePercentage >= 80 ? "bg-emerald-500" :
                                     scorePercentage >= 50 ? "bg-brand-500" : "bg-red-400";

                    return (
                      <Fragment key={p.id}>
                        <tr className="hover:bg-gray-50 transition-all border-b border-gray-100">
                          {/* Rank */}
                          <td className="px-6 py-4 text-center">
                            {p.terminated ? (
                              <span className="text-red-600 font-medium text-2xs">DQ</span>
                            ) : idx === 0 && p.score !== null ? (
                              <span className="inline-flex h-6 w-6 bg-amber-100 border border-amber-300 text-amber-600 font-medium items-center justify-center text-2xs rounded-md">1st</span>
                            ) : idx === 1 && p.score !== null ? (
                              <span className="inline-flex h-6 w-6 bg-gray-100 border border-gray-200 text-gray-600 font-medium items-center justify-center text-2xs rounded-md">2nd</span>
                            ) : idx === 2 && p.score !== null ? (
                              <span className="inline-flex h-6 w-6 bg-amber-100 border border-amber-300 text-amber-700 font-medium items-center justify-center text-2xs rounded-md">3rd</span>
                            ) : (
                              <span className="text-gray-500 font-medium">{idx + 1}</span>
                            )}
                          </td>

                          {/* Candidate details */}
                          <td className="px-6 py-4">
                            <div>
                              <Link
                                href={`/recruitment/candidates/${encodeURIComponent(p.email)}`}
                                className="font-medium text-gray-900 text-sm hover:text-brand-600 transition-colors hover:underline cursor-pointer"
                              >
                                {p.name}
                              </Link>
                              <p className="text-2xs text-gray-500 flex items-center gap-1.5 mt-0.5">
                                <Mail size={11} className="shrink-0" />
                                <span className="truncate">{p.email}</span>
                              </p>
                              <p className="text-2xs text-gray-500 flex items-center gap-1.5">
                                <Phone size={11} className="shrink-0" />
                                <span>{p.phone}</span>
                              </p>
                            </div>
                          </td>

                          {/* Qualifications */}
                          <td className="px-6 py-4">
                            <div>
                              <p className="font-medium text-gray-700">{p.qualification || "N/A"}</p>
                              <p className="text-2xs text-gray-500 flex items-center gap-1 mt-0.5">
                                <Award size={11} className="text-brand-500 shrink-0" />
                                <span>{p.experience || "No Experience reported"}</span>
                              </p>
                            </div>
                          </td>

                          {/* Duration Taken */}
                          <td className="px-6 py-4 text-gray-600 tabular-nums">
                            {formatTime(p.timeTakenSeconds)}
                          </td>

                          {/* Integrity switches */}
                          <td className="px-6 py-4">
                            {p.terminated ? (
                              <span className="inline-flex items-center gap-1 text-2xs font-medium text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-sm">
                                <ShieldAlert size={10} />
                                Disqualified (Tab Switched)
                              </span>
                            ) : p.tabSwitches > 0 ? (
                              <span className="inline-flex items-center gap-1 text-2xs font-medium text-amber-600 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-sm">
                                <ShieldAlert size={10} />
                                {p.tabSwitches} Warning{p.tabSwitches > 1 ? "s" : ""}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-2xs font-medium text-emerald-600 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-sm">
                                <Shield size={10} />
                                Verified Secured
                              </span>
                            )}
                          </td>

                          {/* Marks accuracy */}
                          <td className="px-6 py-4">
                            {p.terminated ? (
                              <span className="font-medium text-red-600 text-xs">Disqualified</span>
                            ) : p.score !== null ? (
                              <div className="w-32 space-y-1">
                                <div className="flex justify-between items-center text-2xs font-medium">
                                  <span className="text-gray-700">{`${p.score} / ${totalQuestions}`}</span>
                                  <span className="text-gray-500">{scorePercentage.toFixed(0)}%</span>
                                </div>
                                <div className="w-full bg-gray-100 h-1.5 overflow-hidden border border-gray-200 rounded-full">
                                  <div className={`h-full ${barColor}`} style={{ width: `${scorePercentage}%` }} />
                                </div>
                              </div>
                            ) : (
                              <span className="text-amber-600 font-medium text-2xs">Evaluating...</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="px-6 py-4 text-center">
                            {p.scoreDetail && (
                              <button
                                onClick={() => router.push(`/recruitment/paper-review/${p.id}`)}
                                className={`p-1.5 border transition-all flex items-center gap-1 font-medium text-2xs mx-auto mb-1 cursor-pointer rounded-lg ${p.scoreDetail.needsReview ? "bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100" : "bg-white border-gray-300 text-gray-700 hover:border-brand-300"}`}
                                title="Open the marking review for writing and speaking answers"
                              >
                                {p.scoreDetail.needsReview ? "Review marks" : "Marks"}
                              </button>
                            )}
                            <button
                              onClick={() => toggleStudentExpand(p.id)}
                              className="p-1.5 bg-white border border-gray-200 hover:border-brand-300 hover:bg-brand-50 text-gray-500 hover:text-brand-600 transition-all flex items-center gap-1 font-medium text-2xs mx-auto cursor-pointer shadow-sm rounded-lg"
                            >
                              <span>Inspect</span>
                              {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                            </button>
                          </td>
                        </tr>

                        {/* Collapsed Answers View */}
                        {isExpanded && (
                          <tr className="bg-gray-50">
                            <td colSpan={7} className="px-8 py-6 border-t border-b border-gray-100">
                              <div className="space-y-4 animate-in slide-in-from-top-2 duration-200">
                                <div className="flex items-center justify-between">
                                  <h5 className="font-semibold text-xs text-gray-500">Response Sheet Audit: {p.name}</h5>
                                  <span className="text-2xs text-gray-500 tabular-nums">Time of Submission: {p.completedAt ? new Date(p.completedAt).toLocaleString() : "Never Completed"}</span>
                                </div>

                                {answersArray.length === 0 ? (
                                  <p className="text-xs text-gray-500 italic">No submissions reported for this applicant.</p>
                                ) : (
                                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {answersArray.map((ans: any, aIdx: number) => (
                                      <div key={aIdx} className={`p-4 border flex items-start gap-3 rounded-lg ${
                                        ans.isCorrect
                                          ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                                          : "bg-red-50 border-red-200 text-red-700"
                                      }`}>
                                        <span className={`h-5 w-5 flex items-center justify-center text-2xs font-medium shrink-0 mt-0.5 border rounded-md ${
                                          ans.isCorrect
                                            ? "bg-emerald-100 text-emerald-600 border-emerald-300"
                                            : "bg-red-100 text-red-600 border-red-300"
                                        }`}>
                                          {ans.isCorrect ? <Check size={10} /> : <X size={10} />}
                                        </span>
                                        <div className="text-xs space-y-1">
                                          <p className="font-medium text-gray-900">Q{ans.questionIndex + 1}: {ans.questionText || `Question ${ans.questionIndex + 1}`}</p>
                                          <p className="text-2xs text-gray-500 mt-1">
                                            Candidate Selection: <span className="font-semibold text-gray-700">{ans.studentAnswer || "N/A"}</span>
                                          </p>
                                          {!ans.isCorrect && (
                                            <p className="text-2xs text-emerald-600">
                                              ✔ Expected Solution: <span className="font-semibold">{ans.correctAnswer}</span>
                                            </p>
                                          )}
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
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
    </div>
  );
}
