"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Edit, Save, X, Printer, Globe, Lock, BookOpen, Clock,
  Trash2, AlertCircle, CheckCircle, Plus,
  Play, ChevronDown, ChevronUp, Trophy, Users, Calendar, Award, GripVertical, School, Briefcase
} from "lucide-react";
import { ShareButton, ShareDialog, SharingBadge } from "@/components/CampusFields";
import ExportPdfButton from "@/components/ExportPdfButton";
import type { Sharing } from "@/lib/sharing";
import Loader, { Spinner } from "@/components/Loader";
import PaperAssessmentView from "@/components/paper/PaperAssessmentView";

interface Question {
  id: string;
  type: string;
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
}

interface Assessment {
  id: string;
  title: string;
  duration: number;
  teaching: string;
  department: string;
  position: string;
  recruitmentFor: string;
  isPublic: boolean;
  questions: any;
  createdById: string;
  generatedBy: string;
  createdAt: string;
}

export default function RecruitmentAssessmentDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = params?.id as string;

  const [token, setToken] = useState<string | null>(null);
  const [recruiterId, setRecruiterId] = useState<string | null>(null);
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit mode
  const [isEditMode, setIsEditMode] = useState(false);
  const [editForm, setEditForm] = useState<{
    title: string;
    duration: number;
    teaching: string;
    department: string;
    position: string;
    recruitmentFor: string;
    isPublic: boolean;
    questions: Question[];
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Add Question / Drag rearrangement States
  const [newQuestionForm, setNewQuestionForm] = useState<any | null>(null);
  const [newQuestionError, setNewQuestionError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Print modal
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [printIncludeAnswers, setPrintIncludeAnswers] = useState(true);

  // Live Hosting States
  const [hosting, setHosting] = useState(false);
  const [conductedSessions, setConductedSessions] = useState<any[]>([]);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  useEffect(() => {
    const t = localStorage.getItem("recruiterToken");
    const u = localStorage.getItem("recruiterUser");
    if (!t || !u) {
      router.push("/admin");
      return;
    }
    setToken(t);
    setRecruiterId(JSON.parse(u).id);
  }, [router]);

  useEffect(() => {
    if (!token || !id) return;
    fetchAssessmentData();
  }, [token, id]);

  const fetchAssessmentData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch assessment details
      const res = await fetch(`/api/recruitment/assessment/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const a = data.assessment;
        const questions = Array.isArray(a.questions) ? a.questions : JSON.parse(a.questions || "[]");
        setAssessment({ ...a, questions });

        // Fetch conducted sessions
        const sessionRes = await fetch("/api/recruitment/sessions", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const sessionData = await sessionRes.json();
        if (sessionRes.ok && sessionData.sessions) {
          // Filter sessions for this assessment ID
          const filtered = sessionData.sessions.filter((s: any) => s.assessmentId === id);
          setConductedSessions(filtered);
        }
      } else {
        setError(data.message || "Recruitment assessment template not found.");
      }
    } catch (err) {
      console.error("Error loading assessment:", err);
      setError("Failed to load recruitment assessment template.");
    } finally {
      setLoading(false);
    }
  };

  const handleHostAssessment = async () => {
    if (!token || !id) return;
    setHosting(true);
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
        // Redirect to recruiter control monitoring dashboard
        router.push(`/live/recruitment/${data.token}/host`);
      } else {
        alert(data.message || "Failed to create live recruitment session.");
      }
    } catch (err) {
      console.error("Error creating live recruitment session:", err);
      alert("Something went wrong. Please check your internet connection.");
    } finally {
      setHosting(false);
    }
  };

  const [askSharing, setAskSharing] = useState(false);
  const startEdit = () => {
    if (!assessment) return;
    setEditForm({
      title: assessment.title,
      duration: assessment.duration,
      teaching: assessment.teaching || "teaching",
      department: assessment.department || "",
      position: assessment.position || "",
      recruitmentFor: assessment.recruitmentFor || "",
      isPublic: assessment.isPublic,
      questions: JSON.parse(JSON.stringify(assessment.questions)),
    });
    setIsEditMode(true);
  };

  const cancelEdit = () => {
    setIsEditMode(false);
    setEditForm(null);
    setSaveError(null);
    setNewQuestionForm(null);
    setNewQuestionError(null);
  };

  const handleSave = async (sharing: Sharing) => {
    if (!editForm) return;
    setAskSharing(false);
    setSaving(true);
    setSaveError(null);
    try {
      const res = await fetch(`/api/recruitment/assessment/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ ...editForm, ...sharing }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        const a = data.assessment;
        const questions = Array.isArray(a.questions) ? a.questions : JSON.parse(a.questions || "[]");
        setAssessment({ ...a, questions });
        setIsEditMode(false);
        setEditForm(null);
      } else {
        setSaveError(data.message || "Failed to save changes.");
      }
    } catch (err: any) {
      setSaveError(err.message || "An error occurred while saving.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!confirm("Permanently delete this recruitment assessment template? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/recruitment/assessment/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        router.push("/recruitment/assessments");
      } else {
        const d = await res.json();
        alert(d.message || "Failed to delete.");
      }
    } catch (err: any) {
      alert("Error: " + err.message);
    }
  };

  const updateEditQuestion = (idx: number, field: string, value: any) => {
    if (!editForm) return;
    const qs = [...editForm.questions];
    (qs[idx] as any)[field] = value;
    setEditForm({ ...editForm, questions: qs });
  };

  const updateEditOption = (qIdx: number, optIdx: number, val: string) => {
    if (!editForm) return;
    const qs = [...editForm.questions];
    qs[qIdx].options[optIdx] = val;
    setEditForm({ ...editForm, questions: qs });
  };

  const addEditQuestion = () => {
    if (!editForm) return;
    if (newQuestionForm) {
      setNewQuestionError("Please fill and save the current draft question first.");
      return;
    }
    setNewQuestionError(null);
    setNewQuestionForm({
      type: "multiple_choice",
      question: "",
      options: ["", "", "", ""],
      correctAnswer: "",
      explanation: ""
    });
  };

  const saveNewQuestion = () => {
    if (!newQuestionForm || !editForm) return;
    if (!newQuestionForm.question.trim()) {
      setNewQuestionError("Please enter the question text.");
      return;
    }

    if (newQuestionForm.type === "multiple_choice") {
      if (newQuestionForm.options.some((opt: string) => !opt.trim())) {
        setNewQuestionError("Please fill out all option fields for multiple choice questions.");
        return;
      }
      if (!newQuestionForm.correctAnswer.trim()) {
        setNewQuestionError("Please select a correct answer.");
        return;
      }
    } else if (newQuestionForm.type === "true_false") {
      if (!newQuestionForm.correctAnswer.trim()) {
        setNewQuestionError("Please select the correct option (True or False).");
        return;
      }
    } else if (newQuestionForm.type === "short_answer") {
      if (!newQuestionForm.correctAnswer.trim()) {
        setNewQuestionError("Please enter the correct answer.");
        return;
      }
    }

    const newQs = [...editForm.questions, {
      id: Date.now().toString(),
      type: newQuestionForm.type,
      question: newQuestionForm.question.trim(),
      options: newQuestionForm.type === "multiple_choice"
        ? newQuestionForm.options.map((o: string) => o.trim())
        : newQuestionForm.type === "true_false"
          ? ["True", "False"]
          : [],
      correctAnswer: newQuestionForm.correctAnswer.trim(),
      explanation: (newQuestionForm.explanation || "").trim()
    }];

    setEditForm({ ...editForm, questions: newQs });
    setNewQuestionForm(null);
    setNewQuestionError(null);
  };

  const removeEditQuestion = (idx: number) => {
    if (!editForm) return;
    setEditForm({ ...editForm, questions: editForm.questions.filter((_, i) => i !== idx) });
  };

  const handlePrint = () => {
    setShowPrintModal(false);
    setTimeout(() => window.print(), 300);
  };

  const questions = isEditMode ? (editForm?.questions || []) : (assessment?.questions || []);
  const isOwner = assessment && assessment.createdById === recruiterId;

  if (loading) return (
    <Loader variant="card" message="Loading recruitment template..." className="min-h-[400px]" />
  );

  if (error || !assessment) return (
    <div className="p-8 space-y-4">
      <Link href="/recruitment/assessments" className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900 transition-colors">
        <ArrowLeft size={16} /> Back to Repository
      </Link>
      <div className="bg-red-50 border border-red-200 p-6 text-red-600 flex items-center gap-3 shadow-sm rounded-xl">
        <AlertCircle size={20} />
        <p>{error || "Assessment not found."}</p>
      </div>
    </div>
  );

  // Assessments made with the Paper Builder open in its preview / editor.
  if ((assessment as any).paper) {
    return (
      <>
        <PaperAssessmentView
          panel="recruitment"
          assessment={assessment}
          isOwner={!!isOwner}
          backHref="/recruitment/assessments"
          hosting={hosting}
          onHost={handleHostAssessment}
          onDelete={handleDelete}
          sessions={conductedSessions}
          onSaved={(p, updated) => setAssessment({ ...(assessment as any), ...updated, paper: p, title: p.title, duration: p.durationMin })}
        />
      </>
    );
  }

  return (
    <>
      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          .no-print { display: none !important; }
          .print-page { padding: 20px; }
        }
      `}</style>

      {askSharing && <ShareDialog panel="recruitment" assessment={assessment} onClose={() => setAskSharing(false)} onConfirm={handleSave} />}

      <div className="p-8 space-y-6 animate-in fade-in slide-in-from-bottom duration-300 print-page text-gray-900">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print border-b border-gray-200 pb-5">
          <div className="flex items-center gap-3">
            <Link
              href="/recruitment/assessments"
              className="p-2.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-600 hover:text-gray-900 transition-colors cursor-pointer rounded-lg"
            >
              <ArrowLeft size={16} />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-2xl font-semibold text-gray-900">{isEditMode ? editForm?.title : assessment.title}</h2>
                {(assessment as any).format === 2 && (
                  <p className="mt-1 text-xs text-amber-800 bg-amber-50 border border-amber-200 px-2 py-1 inline-flex items-center gap-2 rounded-sm">
                    Structured paper (sections, passages, audio). Edit it in the Paper Builder — changes made here are not used in tests.
                    <button onClick={() => router.push(`/recruitment/paper-builder?id=${assessment.id}`)} className="font-medium underline cursor-pointer">Open in Paper Builder</button>
                  </p>
                )}
                <SharingBadge panel="recruitment" assessment={assessment} />
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Generated by {assessment.generatedBy} · {new Date(assessment.createdAt).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditMode && (
              <>
                <button
                  onClick={handleHostAssessment}
                  disabled={hosting}
                  className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-xs font-medium text-white shadow-sm transition-all cursor-pointer border border-brand-600 rounded-lg"
                >
                  {hosting ? <Spinner size={13} /> : <Play size={13} />}
                  Host Live Room
                </button>
                {isOwner && (
                  <>
                    <button onClick={startEdit} className="flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-300 text-xs font-medium text-gray-700 transition-all cursor-pointer rounded-lg">
                      <Edit size={13} /> Edit Template
                    </button>
                    <button onClick={handleDelete} className="flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-red-50 border border-gray-300 hover:border-red-300 text-xs font-medium text-red-600 transition-all cursor-pointer rounded-lg">
                      <Trash2 size={13} /> Delete
                    </button>
                  </>
                )}
              </>
            )}
            {isEditMode && (
              <>
                <button onClick={cancelEdit} className="flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-300 text-xs font-medium text-gray-700 transition-all cursor-pointer rounded-lg">
                  <X size={13} /> Cancel
                </button>
                <button onClick={() => setAskSharing(true)} disabled={saving} className="flex items-center gap-1.5 px-4 py-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-xs font-medium text-white transition-all cursor-pointer shadow-sm border border-red-700 rounded-lg">
                  {saving ? <Spinner size={13} /> : <Save size={13} />} {saving ? "Saving..." : "Save Changes"}
                </button>
              </>
            )}
            {!isEditMode && (
              <>
                <button onClick={() => setShowPrintModal(true)} className="flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-300 text-xs font-medium text-gray-700 transition-all cursor-pointer rounded-lg">
                <Printer size={13} /> Print Template
              </button>
                <ExportPdfButton assessment={assessment} />
                {isOwner && <ShareButton panel="recruitment" assessment={assessment} onSaved={(a) => setAssessment({ ...(assessment as any), isPublic: a.isPublic, campusIds: a.campusIds, recruitmentFor: a.recruitmentFor })} />}
              </>
            )}
          </div>
        </div>

        {saveError && (
          <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 text-xs text-red-600 no-print rounded-lg">
            <AlertCircle size={14} />{saveError}
          </div>
        )}

        {/* Metadata section */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 no-print">
          {isEditMode ? (
            <>
              <div className="bg-white border border-gray-200 p-4 col-span-2 space-y-1.5 shadow-sm rounded-xl">
                <label className="text-2xs font-medium text-gray-500">Assessment Title</label>
                <input value={editForm?.title || ""} onChange={(e) => setEditForm({ ...editForm!, title: e.target.value })}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-brand-600 rounded-lg" />
              </div>
              <div className="bg-white border border-gray-200 p-4 space-y-1.5 shadow-sm rounded-xl">
                <label className="text-2xs font-medium text-gray-500">Job Role / Position</label>
                <input value={editForm?.position || ""} onChange={(e) => setEditForm({ ...editForm!, position: e.target.value })}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg" />
              </div>
              <div className="bg-white border border-gray-200 p-4 space-y-1.5 shadow-sm rounded-xl">
                <label className="text-2xs font-medium text-gray-500">Duration (mins)</label>
                <input type="number" value={editForm?.duration || 30} onChange={(e) => setEditForm({ ...editForm!, duration: parseInt(e.target.value) })}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg" />
              </div>

              <div className="bg-white border border-gray-200 p-4 space-y-1.5 shadow-sm rounded-xl">
                <label className="text-2xs font-medium text-gray-500">Department</label>
                <input value={editForm?.department || ""} onChange={(e) => setEditForm({ ...editForm!, department: e.target.value })}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-600 rounded-lg" />
              </div>
              <div className="bg-white border border-gray-200 p-4 space-y-1.5 shadow-sm rounded-xl">
                <label className="text-2xs font-medium text-gray-500">Teaching Mode</label>
                <select value={editForm?.teaching || "teaching"} onChange={(e) => setEditForm({ ...editForm!, teaching: e.target.value })}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm text-gray-900 outline-none focus:border-brand-600 rounded-lg">
                  <option value="teaching">Teaching</option>
                  <option value="non_teaching">Non-Teaching</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="bg-white border border-gray-200 p-4 flex items-center gap-3 shadow-sm rounded-xl">
                <Briefcase className="text-brand-600 shrink-0" size={20} />
                <div><label className="text-2xs font-medium text-gray-500">Job Role</label><p className="text-sm font-medium text-gray-900 mt-0.5">{assessment.position}</p></div>
              </div>
              <div className="bg-white border border-gray-200 p-4 flex items-center gap-3 shadow-sm rounded-xl">
                <Clock className="text-brand-600 shrink-0" size={20} />
                <div><label className="text-2xs font-medium text-gray-500">Duration</label><p className="text-sm font-medium text-gray-900 mt-0.5">{assessment.duration} mins</p></div>
              </div>
              <div className="bg-white border border-gray-200 p-4 col-span-2 flex items-center gap-3 shadow-sm rounded-xl">
                <School className="text-brand-600 shrink-0" size={20} />
                <div><label className="text-2xs font-medium text-gray-500">Recruitment Target</label><p className="text-sm font-medium text-gray-900 mt-0.5">{assessment.recruitmentFor} · {assessment.department}</p></div>
              </div>
            </>
          )}
        </div>

        {/* Print Header (visible on print only) */}
        <div className="hidden print:block mb-6">
          <h1 className="text-2xl font-semibold">{assessment.title}</h1>
          <p className="text-sm">Job Role: {assessment.position} | Recruiter Target: {assessment.recruitmentFor} | Duration: {assessment.duration} mins</p>
          <hr className="mt-3" />
        </div>

        {/* Questions Area */}
        <div className="space-y-4">
          <div className="flex items-center justify-between no-print border-b border-gray-200 pb-3">
            <h3 className="text-base font-semibold text-gray-900">{questions.length} Questions</h3>
            {isEditMode && (
              <button onClick={addEditQuestion} className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 border border-gray-300 transition-all cursor-pointer rounded-lg">
                <Plus size={12} /> Add Question
              </button>
            )}
          </div>

          {/* New Question Draft Form */}
          {isEditMode && newQuestionForm && (
            <div className="bg-white border border-brand-300 p-6 space-y-4 shadow-sm rounded-xl">
              <div className="flex items-center justify-between border-b border-gray-200 pb-3">
                <span className="text-xs font-medium text-brand-600">Draft New Question</span>
                <button onClick={() => { setNewQuestionForm(null); setNewQuestionError(null); }} className="p-1 text-gray-500 hover:text-gray-900 transition-colors cursor-pointer">
                  <X size={14} />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-500">Question Type</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { val: "multiple_choice", label: "Multiple Choice" },
                    { val: "true_false", label: "True / False" },
                    { val: "short_answer", label: "Short Answer" }
                  ].map((t) => (
                    <button
                      key={t.val}
                      type="button"
                      onClick={() => {
                        setNewQuestionForm({
                          ...newQuestionForm,
                          type: t.val,
                          options: t.val === "multiple_choice" ? ["", "", "", ""] : t.val === "true_false" ? ["True", "False"] : [],
                          correctAnswer: t.val === "true_false" ? "True" : ""
                        });
                        setNewQuestionError(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-medium border transition-all cursor-pointer rounded-lg ${
                        newQuestionForm.type === t.val
                          ? "bg-brand-600 border-brand-600 text-white"
                          : "bg-white border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-300"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-500">Question Text</label>
                <textarea
                  value={newQuestionForm.question}
                  onChange={(e) => setNewQuestionForm({ ...newQuestionForm, question: e.target.value })}
                  placeholder="Type the question..."
                  rows={2}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-brand-600 resize-none rounded-lg"
                />
              </div>

              {newQuestionForm.type === "multiple_choice" && (
                <div className="space-y-3">
                  <label className="text-2xs font-medium text-gray-500">Options</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {newQuestionForm.options.map((opt: string, optIdx: number) => (
                      <div key={optIdx} className="flex items-center gap-2">
                        <span className="text-xs font-medium text-brand-600">{String.fromCharCode(65 + optIdx)}.</span>
                        <input
                          value={opt}
                          onChange={(e) => {
                            const newOpts = [...newQuestionForm.options];
                            newOpts[optIdx] = e.target.value;
                            setNewQuestionForm({ ...newQuestionForm, options: newOpts });
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                          className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand-600 rounded-lg"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 mt-2">
                    <label className="text-2xs font-medium text-gray-500">Correct Answer</label>
                    <select
                      value={newQuestionForm.correctAnswer}
                      onChange={(e) => setNewQuestionForm({ ...newQuestionForm, correctAnswer: e.target.value })}
                      className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand-600 rounded-lg"
                    >
                      <option value="">Select Correct Option</option>
                      {newQuestionForm.options.map((opt: string, optIdx: number) => {
                        const label = opt.trim() || `Option ${String.fromCharCode(65 + optIdx)}`;
                        return (
                          <option key={optIdx} value={opt}>
                            {String.fromCharCode(65 + optIdx)}. {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              )}

              {newQuestionForm.type === "true_false" && (
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-500">Correct Answer</label>
                  <div className="flex gap-4">
                    {["True", "False"].map((val) => (
                      <label key={val} className="flex items-center gap-2 cursor-pointer text-xs text-gray-700">
                        <input
                          type="radio"
                          name="tf_answer"
                          value={val}
                          checked={newQuestionForm.correctAnswer === val}
                          onChange={() => setNewQuestionForm({ ...newQuestionForm, correctAnswer: val })}
                          className="accent-brand-600"
                        />
                        {val}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {newQuestionForm.type === "short_answer" && (
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-500">Correct Answer Solution</label>
                  <input
                    value={newQuestionForm.correctAnswer}
                    onChange={(e) => setNewQuestionForm({ ...newQuestionForm, correctAnswer: e.target.value })}
                    placeholder="Enter the expected correct answer..."
                    className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand-600 rounded-lg"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-500">Explanation / Reasoning (Optional)</label>
                <textarea
                  value={newQuestionForm.explanation || ""}
                  onChange={(e) => setNewQuestionForm({ ...newQuestionForm, explanation: e.target.value })}
                  placeholder="Explain why this answer is correct..."
                  rows={2}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none resize-none italic focus:border-brand-600 rounded-lg"
                />
              </div>

              {newQuestionError && (
                <div className="p-2.5 bg-red-50 border border-red-200 text-red-600 text-xs rounded-lg">
                  {newQuestionError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => { setNewQuestionForm(null); setNewQuestionError(null); }}
                  className="px-3 py-1.5 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 border border-gray-300 transition-all cursor-pointer rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveNewQuestion}
                  className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-xs font-medium text-white shadow-sm border border-red-600 cursor-pointer rounded-lg"
                >
                  Save Question
                </button>
              </div>
            </div>
          )}

          {/* Question List */}
          {questions.map((q: Question, idx: number) => (
            <div
              key={q.id || idx}
              draggable={isEditMode}
              onDragStart={(e) => {
                if (!isEditMode) return;
                setDraggedIndex(idx);
              }}
              onDragOver={(e) => {
                if (!isEditMode) return;
                e.preventDefault();
              }}
              onDrop={(e) => {
                if (!isEditMode || draggedIndex === null) return;
                const updated = [...editForm!.questions];
                const draggedItem = updated[draggedIndex];
                updated.splice(draggedIndex, 1);
                updated.splice(idx, 0, draggedItem);
                setEditForm({ ...editForm!, questions: updated });
                setDraggedIndex(null);
              }}
              className={`bg-white border border-gray-200 p-6 print:bg-white print:border-gray-200 print:border print:mb-4 print:rounded-none transition-all rounded-xl ${
                isEditMode ? "hover:border-brand-600/30 active:opacity-50 shadow-sm" : "shadow-sm"
              }`}
            >
              <div className="flex items-center gap-2 mb-3 no-print">
                {isEditMode && (
                  <div className="cursor-move p-1 text-gray-500 hover:text-gray-900" title="Drag to reorder">
                    <GripVertical size={14} />
                  </div>
                )}
                <span className="h-6 w-6 bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center font-medium text-2xs shrink-0 rounded-md">{idx + 1}</span>
                <span className="text-2xs font-medium capitalize text-gray-500">{q.type.replace("_", " ")}</span>
                {isEditMode && (
                  <button onClick={() => removeEditQuestion(idx)} className="ml-auto p-1 text-gray-500 hover:text-red-600 transition-colors cursor-pointer"><Trash2 size={12} /></button>
                )}
              </div>
              <p className="text-sm font-medium mb-1 print:hidden text-gray-900">{idx + 1}.</p>

              {isEditMode ? (
                <textarea value={q.question} onChange={(e) => updateEditQuestion(idx, "question", e.target.value)} rows={2}
                  className="w-full bg-white border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-brand-600 resize-none mb-3 rounded-lg" />
              ) : (
                <p className="text-sm font-medium text-gray-900 mb-4">{q.question}</p>
              )}

              {q.type === "multiple_choice" && q.options?.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
                  {q.options.map((opt: string, optIdx: number) => (
                    <div key={optIdx} className="flex items-center gap-2">
                      <span className="text-2xs font-medium text-brand-600 shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                      {isEditMode ? (
                        <input value={opt} onChange={(e) => updateEditOption(idx, optIdx, e.target.value)}
                          className="w-full bg-white border border-gray-300 px-2 py-1.5 text-xs text-gray-900 outline-none focus:border-brand-600 rounded-lg" />
                      ) : (
                        <span className="w-full bg-gray-50 border border-gray-200 px-3 py-2 text-xs text-gray-700 print:border-gray-200 rounded-lg">{opt}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className={`mt-3 p-3 bg-emerald-50 border border-emerald-100 rounded-lg ${!printIncludeAnswers ? "print:hidden" : ""}`}>
                {isEditMode && editForm ? (
                  <div className="space-y-1">
                    <label className="text-2xs font-medium text-emerald-800">Correct Answer</label>
                    <input value={q.correctAnswer} onChange={(e) => updateEditQuestion(idx, "correctAnswer", e.target.value)}
                      className="w-full bg-white border border-emerald-200 px-3 py-1.5 text-xs text-emerald-800 outline-none rounded-lg" />
                  </div>
                ) : (
                  <p className="text-2xs font-medium text-emerald-700">
                    ✔ Answer: <span className="text-emerald-950 font-semibold">{q.correctAnswer}</span>
                  </p>
                )}
                {q.explanation && !isEditMode && (
                  <p className="text-2xs text-gray-500 italic mt-1 leading-relaxed">{q.explanation}</p>
                )}
                {isEditMode && (
                  <div className="space-y-1 mt-2">
                    <label className="text-2xs font-medium text-gray-500">Explanation</label>
                    <textarea value={q.explanation || ""} onChange={(e) => updateEditQuestion(idx, "explanation", e.target.value)} rows={2}
                      className="w-full bg-white border border-gray-300 px-2 py-1.5 text-xs text-gray-700 outline-none resize-none italic focus:border-brand-600 rounded-lg" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Conducted Sessions Accordion */}
        <div className="mt-12 space-y-6 no-print">
          <div className="flex items-center gap-3 border-b border-gray-200 pb-4">
            <div className="h-10 w-10 bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center rounded-lg">
              <Calendar size={18} />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">Conducted Recruitment Rooms</h3>
              <p className="text-xs text-gray-500 mt-0.5">List of live evaluation rooms launched for this template</p>
            </div>
          </div>

          {conductedSessions.length === 0 ? (
            <div className="bg-white border border-gray-200 p-8 text-center text-gray-500 text-xs shadow-sm rounded-xl">
              <p className="font-medium text-gray-900">No Conducted Rooms Yet</p>
              <p className="text-gray-600 mt-1 max-w-sm mx-auto leading-relaxed">
                Click on <span className="text-brand-600 font-medium">"Host Live Room"</span> in the header to launch a live room and invite applicants in real-time.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {conductedSessions.map((session) => {
                const isExpanded = expandedSessionId === session.id;
                const formattedTime = new Date(session.createdAt).toLocaleString();
                const totalQ = Array.isArray(assessment?.questions) ? assessment?.questions.length : 0;

                return (
                  <div key={session.id} className="bg-white border border-gray-200 overflow-hidden transition-all shadow-sm rounded-xl">
                    {/* Header */}
                    <button
                      onClick={() => setExpandedSessionId(isExpanded ? null : session.id)}
                      className="w-full text-left p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-gray-50 transition-all cursor-pointer animate-in fade-in"
                    >
                      <div className="flex items-center gap-4">
                        <div className={`h-8 w-8 flex items-center justify-center text-xs font-medium shrink-0 rounded-lg ${
                          session.status === "COMPLETED" ? "bg-emerald-50 text-emerald-600 border border-emerald-100" :
                          session.status === "ACTIVE" ? "bg-brand-50 text-brand-600 border border-brand-100" :
                          "bg-gray-100 text-gray-500 border border-gray-200"
                        }`}>
                          {session.status === "COMPLETED" ? "C" : session.status === "ACTIVE" ? "A" : "W"}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{formattedTime}</p>
                          <p className="text-2xs text-gray-500 mt-0.5">Token ID: {session.token}</p>
                        </div>
                      </div>

                      <div className="flex items-center gap-6 text-xs shrink-0">
                        <div className="text-right">
                          <p className="text-2xs text-gray-500 font-medium">Applicants</p>
                          <p className="font-medium text-gray-800 mt-0.5">{session.stats.participantCount} Joined</p>
                        </div>

                        {session.status === "COMPLETED" && (
                          <>
                            <div className="text-right">
                              <p className="text-2xs text-gray-500 font-medium">Top Score</p>
                              <p className="font-medium text-brand-600 mt-0.5">{session.stats.highScore ?? "-"} / {totalQ}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-2xs text-gray-500 font-medium">Average</p>
                              <p className="font-medium text-emerald-600 mt-0.5">{session.stats.avgScore ?? "-"} / {totalQ}</p>
                            </div>
                          </>
                        )}

                        <span className={`text-2xs font-medium px-2.5 py-0.5 rounded-sm ${
                          session.status === "COMPLETED" ? "bg-emerald-50 text-emerald-800 border border-emerald-100" :
                          session.status === "ACTIVE" ? "bg-brand-50 text-brand-800 border border-brand-200" :
                          "bg-gray-100 text-gray-500 border border-gray-200"
                        }`}>
                          <span className="status-text">{session.status}</span>
                        </span>

                        {isExpanded ? <ChevronUp size={16} className="text-gray-500" /> : <ChevronDown size={16} className="text-gray-500" />}
                      </div>
                    </button>

                    {/* Accordion Body */}
                    {isExpanded && (
                      <div className="border-t border-gray-200 bg-gray-50 p-6 space-y-6 animate-in slide-in-from-top duration-200">
                        {/* Live Control Dashboard Option */}
                        {(session.status === "WAITING" || session.status === "ACTIVE") && (
                          <div className="bg-white border border-brand-200 p-4 flex flex-col sm:flex-row justify-between sm:items-center gap-4 shadow-sm rounded-xl">
                            <div>
                              <p className="text-xs font-medium text-brand-600">Active Live Exam Dashboard Available</p>
                              <p className="text-2xs text-gray-500 mt-0.5">
                                This live recruitment evaluation session is currently active. Access the dashboard to view applicant list and monitor focus violations.
                              </p>
                            </div>
                            <Link
                              href={`/live/recruitment/${session.token}/host`}
                              className="bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs font-medium text-white text-center transition-all shrink-0 cursor-pointer shadow-sm border border-brand-600 rounded-xl"
                            >
                              Open Live Dashboard
                            </Link>
                          </div>
                        )}

                        {/* Summary Details */}
                        <div className="bg-white border border-gray-200 p-5 shadow-sm space-y-3 rounded-xl">
                          <h4 className="text-xs font-semibold text-gray-500 flex items-center gap-2">
                            <Trophy size={14} className="text-brand-600" />
                            Session Summary Stats
                          </h4>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs">
                            <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg">
                              <span className="text-2xs font-medium text-gray-500">Participant Count</span>
                              <p className="font-semibold text-gray-900 mt-1">{session.stats.participantCount}</p>
                            </div>
                            <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg">
                              <span className="text-2xs font-medium text-gray-500">Average Performance</span>
                              <p className="font-semibold text-brand-600 mt-1">{session.stats.avgScore} Qs ({totalQ > 0 ? ((session.stats.avgScore / totalQ) * 100).toFixed(0) : 0}%)</p>
                            </div>
                            <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg">
                              <span className="text-2xs font-medium text-gray-500">Highest Score</span>
                              <p className="font-semibold text-emerald-600 mt-1">{session.stats.highScore} / {totalQ}</p>
                            </div>
                            <div className="bg-gray-50 border border-gray-200 p-3 rounded-lg">
                              <span className="text-2xs font-medium text-gray-500">Lowest Score</span>
                              <p className="font-semibold text-red-600 mt-1">{session.stats.lowScore} / {totalQ}</p>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Print Setup Modal */}
      {showPrintModal && (
        <div className="fixed inset-0 bg-gray-950/50 z-[250] flex items-center justify-center p-4 no-print animate-in fade-in">
          <div className="max-w-sm w-full bg-white border border-gray-200 p-6 space-y-6 shadow-md text-gray-900 rounded-xl">
            <div className="text-center space-y-2">
              <h3 className="text-lg font-semibold text-gray-900">Export Question Paper</h3>
              <p className="text-xs text-gray-500">Configure formatting rules for the printer stylesheet output.</p>
            </div>

            <div className="space-y-4">
              <label className="flex items-center gap-3 cursor-pointer text-xs font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={printIncludeAnswers}
                  onChange={(e) => setPrintIncludeAnswers(e.target.checked)}
                  className="accent-brand-600"
                />
                Include Correct Answer Sheets
              </label>
              <p className="text-2xs text-gray-500 pl-6">Disable to print a clean test paper for physical candidate distribution.</p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => setShowPrintModal(false)}
                className="flex-1 bg-white hover:bg-gray-50 border border-gray-300 text-gray-700 py-3 text-xs font-medium transition-all cursor-pointer shadow-sm rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handlePrint}
                className="flex-1 bg-brand-600 hover:bg-brand-700 text-white py-3 text-xs font-medium transition-all cursor-pointer border border-brand-600 shadow-sm rounded-lg"
              >
                Trigger Print Dialog
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
