"use client";

import { useState, useEffect, useRef } from "react";
import { LOGO_SRC } from "@/lib/logo";
import { useRouter } from "next/navigation";
import {
  UploadCloud, FileText, Sliders, Zap, Plus, Trash2,
  CheckCircle, AlertCircle, Save, X, GripVertical, Printer, FileDown,
  Image as ImageIcon, RefreshCw, Edit2, ArrowLeft, Lightbulb, TimerIcon
} from "lucide-react";
import Loader, { Spinner } from "@/components/Loader";
import { CampusSelect, SharingField } from "@/components/CampusFields";
import { GROUP_NAME, NO_SHARING, sharingError, type Sharing } from "@/lib/sharing";
import dynamic from "next/dynamic";

const PDFDownloadLink = dynamic(
  () => import("@react-pdf/renderer").then((m) => ({ default: m.PDFDownloadLink })),
  { ssr: false }
);

import QuestionBankPDFDocument from "@/components/teacher/QuestionBankPDFDocument";

interface Question {
  id: string;
  type: string; // "multiple_choice" | "true_false" | "short_answer" | "diagram_mcq" | "diagram_short_answer"
  question: string;
  options: string[];
  correctAnswer: string;
  explanation?: string;
  imageUrl?: string; // Cloudinary URL (after save) or base64 (pending upload)
  imagePending?: boolean; // true = base64, not yet uploaded to Cloudinary
  imageGenerating?: boolean; // true = AI is currently generating image
}

export default function GeneratePage() {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [teacher, setTeacher] = useState<any>(null);

  // Generator form
  const [files, setFiles] = useState<File[]>([]);
  const [generationMode, setGenerationMode] = useState<"pdf_only" | "pdf_context" | "text_only">("pdf_only");
  const [contextText, setContextText] = useState("");
  
  // Advanced configuration
  const [difficulty, setDifficulty] = useState("mixed");
  const [topic, setTopic] = useState("");
  const [syllabus, setSyllabus] = useState("CBSE");
  const [grade, setGrade] = useState("5th Grade");
  const [assessmentStyle, setAssessmentStyle] = useState("standard");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [numQuestions, setNumQuestions] = useState(10);
  const [questionTypes, setQuestionTypes] = useState({
    multiple_choice: true,
    true_false: true,
    short_answer: false,
    diagram_mcq: false,
    diagram_short_answer: false,
  });
  const [generatorLoading, setGeneratorLoading] = useState(false);
  const [generatorError, setGeneratorError] = useState<string | null>(null);
  const [generatedQuestions, setGeneratedQuestions] = useState<Question[]>([]);

  // Add Question / Drag rearrangement States
  const [newQuestionForm, setNewQuestionForm] = useState<any | null>(null);
  const [newQuestionError, setNewQuestionError] = useState<string | null>(null);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const newImageInputRef = useRef<HTMLInputElement>(null);

  const [editingImageIdx, setEditingImageIdx] = useState<Record<number, boolean>>({});
  const [isStateLoaded, setIsStateLoaded] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [formHeight, setFormHeight] = useState<number | null>(null);

  // Resize observer for form height
  useEffect(() => {
    if (!formRef.current) return;
    const resizeObserver = new ResizeObserver((entries) => {
      for (let entry of entries) {
        setFormHeight(entry.target.clientHeight);
      }
    });
    resizeObserver.observe(formRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  const facts = [
    "The word 'school' comes from the ancient Greek word 'schole', which originally meant 'free time' or 'leisure'.",
    "AI can process millions of tokens of context, enabling it to read entire textbooks in seconds.",
    "The oldest continuously operating university in the world is the University of Al-Qarawiyyin, founded in 859 AD in Fez, Morocco.",
    "Adaptive learning systems use AI to adjust the difficulty of questions based on a student's performance in real time.",
    "The concept of multiple-choice questions was first introduced in the early 20th century to grade military recruits quickly.",
    "Studies show that taking practice tests can improve long-term retention of information by up to 50% compared to just studying.",
  ];

  const [currentFact, setCurrentFact] = useState(facts[0]);

  useEffect(() => {
    if (!generatorLoading) return;
    const interval = setInterval(() => {
      setCurrentFact(facts[Math.floor(Math.random() * facts.length)]);
    }, 4000);
    return () => clearInterval(interval);
  }, [generatorLoading]);

  // Save modal
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [saveLoading, setSaveLoading] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveForm, setSaveForm] = useState({
    title: "",
    duration: 30,
    subject: "",
    lesson: "",
  });
  const [sharing, setSharing] = useState<Sharing>(NO_SHARING);

  // Print / Export Popups and layouts states
  const [activePrintMode, setActivePrintMode] = useState<"print" | "pdf">("print");
  const [showPrintConfigModal, setShowPrintConfigModal] = useState(false);
  const [printConfig, setPrintConfig] = useState({
    assessmentName: "",
    schoolName: "",
    subject: "",
    lesson: "",
    grade: "5th Grade",
    date: "",
    day: "",
    duration: "30 Minutes",
    generatedBy: "",
    includeAnswers: true,
  });

  const openPrintModal = (mode: "print" | "pdf") => {
    setActivePrintMode(mode);
    setPrintConfig({
      assessmentName: printConfig.assessmentName || saveForm.title || (topic || "AI Generated") + " Assessment",
      schoolName: printConfig.schoolName || teacher?.campus?.name || GROUP_NAME,
      subject: printConfig.subject || saveForm.subject || subjectFromSelection(),
      lesson: printConfig.lesson || saveForm.lesson || "Chapter 1",
      grade: printConfig.grade || grade || "5th Grade",
      date: printConfig.date || new Date().toLocaleDateString("en-IN"),
      day: printConfig.day || new Date().toLocaleDateString("en-IN", { weekday: 'long' }),
      duration: printConfig.duration || `${saveForm.duration || 30} Minutes`,
      generatedBy: printConfig.generatedBy || teacher?.name || teacher?.email?.split("@")[0] || "",
      includeAnswers: printConfig.includeAnswers !== undefined ? printConfig.includeAnswers : true,
    });
    setShowPrintConfigModal(true);
  };

  const openSaveModal = () => {
    setPrintConfig({
      assessmentName: printConfig.assessmentName || saveForm.title || (topic || "AI Generated") + " Assessment",
      schoolName: printConfig.schoolName || teacher?.campus?.name || GROUP_NAME,
      subject: printConfig.subject || saveForm.subject || subjectFromSelection(),
      lesson: printConfig.lesson || saveForm.lesson || "Chapter 1",
      grade: printConfig.grade || grade || "5th Grade",
      date: printConfig.date || new Date().toLocaleDateString("en-IN"),
      day: printConfig.day || new Date().toLocaleDateString("en-IN", { weekday: 'long' }),
      duration: printConfig.duration || `${saveForm.duration || 30} Minutes`,
      generatedBy: printConfig.generatedBy || teacher?.name || teacher?.email?.split("@")[0] || "",
      includeAnswers: printConfig.includeAnswers !== undefined ? printConfig.includeAnswers : true,
    });
    setShowSaveModal(true);
  };

  useEffect(() => {
    setIsMounted(true);
    const t = localStorage.getItem("teacherToken");
    const u = localStorage.getItem("teacherUser");
    if (!t || !u) { router.push("/admin"); return; }
    setToken(t);
    setTeacher(JSON.parse(u));

    // Load saved generator state from localStorage
    try {
      const savedGenQuestions = localStorage.getItem("teach_generatedQuestions");
      if (savedGenQuestions) {
        setGeneratedQuestions(JSON.parse(savedGenQuestions));
      }

      const savedGenMode = localStorage.getItem("teach_generationMode");
      if (savedGenMode) setGenerationMode(savedGenMode as any);

      const savedContextText = localStorage.getItem("teach_contextText");
      if (savedContextText) setContextText(savedContextText);

      const savedDiff = localStorage.getItem("teach_difficulty");
      if (savedDiff) setDifficulty(savedDiff);

      const savedTopic = localStorage.getItem("teach_topic");
      if (savedTopic) setTopic(savedTopic);

      const savedSyllabus = localStorage.getItem("teach_syllabus");
      if (savedSyllabus) setSyllabus(savedSyllabus);

      const savedGrade = localStorage.getItem("teach_grade");
      if (savedGrade) setGrade(savedGrade);

      const savedAssessmentStyle = localStorage.getItem("teach_assessmentStyle");
      if (savedAssessmentStyle) setAssessmentStyle(savedAssessmentStyle);

      const savedNumQuestions = localStorage.getItem("teach_numQuestions");
      if (savedNumQuestions) setNumQuestions(Number(savedNumQuestions));

      const savedQuestionTypes = localStorage.getItem("teach_questionTypes");
      if (savedQuestionTypes) {
        setQuestionTypes(JSON.parse(savedQuestionTypes));
      }
    } catch (err) {
      console.warn("Failed to load saved assessment generator state from localStorage:", err);
    }
    setIsStateLoaded(true);
  }, [router]);

  // Auto-save generator state to localStorage
  useEffect(() => {
    if (!isStateLoaded) return;
    try {
      localStorage.setItem("teach_generatedQuestions", JSON.stringify(generatedQuestions));
      localStorage.setItem("teach_generationMode", generationMode);
      localStorage.setItem("teach_contextText", contextText);
      localStorage.setItem("teach_difficulty", difficulty);
      localStorage.setItem("teach_topic", topic);
      localStorage.setItem("teach_syllabus", syllabus);
      localStorage.setItem("teach_grade", grade);
      localStorage.setItem("teach_assessmentStyle", assessmentStyle);
      localStorage.setItem("teach_numQuestions", String(numQuestions));
      localStorage.setItem("teach_questionTypes", JSON.stringify(questionTypes));
    } catch (err) {
      console.warn("Failed to save assessment generator state to localStorage:", err);
    }
  }, [
    isStateLoaded,
    generatedQuestions,
    generationMode,
    contextText,
    difficulty,
    topic,
    syllabus,
    grade,
    assessmentStyle,
    numQuestions,
    questionTypes
  ]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const selectedFiles = Array.from(e.target.files);
      const validFilesList: File[] = [];
      let err: string | null = null;
      
      for (const f of selectedFiles) {
        const ext = f.name.split(".").pop()?.toLowerCase();
        if (ext !== "pdf" && ext !== "docx" && ext !== "txt") {
          err = "Unsupported format. Upload PDF, DOCX or TXT.";
        } else {
          validFilesList.push(f);
        }
      }
      
      if (err) {
        setGeneratorError(err);
      } else {
        setFiles(prev => [...prev, ...validFilesList]);
        setGeneratorError(null);
      }
    }
  };

  const removeFile = (idx: number) => {
    setFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const subjectFromSelection = () => {
    if (topic) return topic;
    if (teacher?.subjects?.[0]) return teacher.subjects[0];
    return "General";
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (generationMode !== "text_only" && files.length === 0) {
      setGeneratorError("Please upload at least one source document.");
      return;
    }
    if (generationMode !== "pdf_only" && !contextText.trim()) {
      setGeneratorError("Please enter custom contextual instructions.");
      return;
    }

    const types = Object.entries(questionTypes).filter(([, v]) => v).map(([k]) => k).join(",");
    if (!types) { setGeneratorError("Select at least one question type."); return; }

    setGeneratorLoading(true);
    setGeneratorError(null);
    setGeneratedQuestions([]);

    const formData = new FormData();
    files.forEach(f => {
      formData.append("file", f);
    });
    formData.append("numQuestions", numQuestions.toString());
    formData.append("questionTypes", types);
    formData.append("generationMode", generationMode);
    formData.append("contextText", contextText);
    formData.append("difficulty", difficulty);
    formData.append("topic", topic);
    formData.append("syllabus", syllabus);
    formData.append("grade", grade);
    formData.append("assessmentStyle", assessmentStyle);

    try {
      const res = await fetch("/api/teacher/assessment/generate", { method: "POST", headers: { Authorization: `Bearer ${localStorage.getItem("teacherToken")}` }, body: formData });
      const data = await res.json();
      if (res.ok && data.success) {
        const questions: Question[] = data.questions;
        
        let autoTitle = "";
        if (generationMode !== "text_only" && files.length > 0) {
          const firstFile = files[0];
          const baseName = firstFile.name.substring(0, firstFile.name.lastIndexOf(".")) || firstFile.name;
          autoTitle = baseName + " Assessment";
        } else {
          autoTitle = (topic || "AI Generated") + " Assessment";
        }
        
        setSaveForm({
          title: autoTitle,
          duration: 30,
          subject: subjectFromSelection(),
          lesson: "Chapter 1"
        });

        setPrintConfig({
          assessmentName: autoTitle,
          schoolName: teacher?.campus?.name || GROUP_NAME,
          subject: subjectFromSelection(),
          lesson: "Chapter 1",
          grade: grade || "5th Grade",
          date: new Date().toLocaleDateString("en-IN"),
          day: new Date().toLocaleDateString("en-IN", { weekday: 'long' }),
          duration: "30 Minutes",
          generatedBy: teacher?.name || teacher?.email?.split("@")[0] || "",
          includeAnswers: true,
        });

        // Mark diagram questions as generating
        const markedQuestions = questions.map((q) =>
          isDiagramType(q.type) ? { ...q, imageGenerating: true } : q,
        );
        setGeneratedQuestions(markedQuestions);

        // Generate images for diagram questions in parallel
        const imagePromises = markedQuestions.map(async (q, idx) => {
          if (!isDiagramType(q.type)) return;
          try {
            const imgRes = await fetch("/api/teacher/generate-diagram-image", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("teacherToken")}` },
              body: JSON.stringify({
                questionText: q.question,
                context: contextText,
              }),
            });
            const imgData = await imgRes.json();
            setGeneratedQuestions((prev) => {
              const updated = [...prev];
              updated[idx] = {
                ...updated[idx],
                imageGenerating: false,
                imageUrl: imgData.success ? imgData.base64 : undefined,
                imagePending: imgData.success ? true : false,
              };
              return updated;
            });
          } catch {
            setGeneratedQuestions((prev) => {
              const updated = [...prev];
              updated[idx] = { ...updated[idx], imageGenerating: false };
              return updated;
            });
          }
        });
        await Promise.allSettled(imagePromises);
      } else {
        setGeneratorError(data.message || "Failed to generate questions.");
      }
    } catch (err: any) {
      setGeneratorError("Network error: " + err.message);
    } finally {
      setGeneratorLoading(false);
    }
  };

  const handleSaveAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = printConfig.assessmentName.trim();
    const subject = printConfig.subject.trim();
    const lesson = printConfig.lesson ? printConfig.lesson.trim() : "General";
    const durationNum = parseInt(printConfig.duration.replace(/\D/g, ""), 10) || 30;

    if (!title || !subject) {
      setSaveError("Assessment Name and Subject are required.");
      return;
    }
    const problem = sharingError("teacher", sharing);
    if (problem) {
      setSaveError(problem);
      return;
    }

    setSaveLoading(true);
    setSaveError(null);

    try {
      // 1. Upload any pending (base64) images to Cloudinary
      const finalQuestions = await uploadPendingImages(
        generatedQuestions,
        token!,
      );

      // 2. Clean imageGenerating / imagePending flags before saving
      const cleanQuestions = finalQuestions.map(
        ({ imageGenerating, imagePending, ...rest }: any) => rest,
      );

      const res = await fetch("/api/teacher/assessment/save", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          title,
          duration: durationNum,
          subject,
          lesson,
          isPublic: sharing.isPublic,
          questions: cleanQuestions
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        localStorage.removeItem("teach_generatedQuestions");
        localStorage.removeItem("teach_generationMode");
        localStorage.removeItem("teach_contextText");
        localStorage.removeItem("teach_difficulty");
        localStorage.removeItem("teach_topic");
        localStorage.removeItem("teach_syllabus");
        localStorage.removeItem("teach_grade");
        localStorage.removeItem("teach_assessmentStyle");
        localStorage.removeItem("teach_numQuestions");
        localStorage.removeItem("teach_questionTypes");

        router.push("/teacher/assessments");
      } else {
        setSaveError(data.message || "Failed to save assessment.");
      }
    } catch (err: any) {
      setSaveError(err.message);
    } finally {
      setSaveLoading(false);
    }
  };

  const handleDiscardAssessment = () => {
    if (
      window.confirm(
        "Are you sure you want to discard this generated assessment? This will clear the current question board and reset your inputs.",
      )
    ) {
      localStorage.removeItem("teach_generatedQuestions");
      localStorage.removeItem("teach_generationMode");
      localStorage.removeItem("teach_contextText");
      localStorage.removeItem("teach_difficulty");
      localStorage.removeItem("teach_topic");
      localStorage.removeItem("teach_syllabus");
      localStorage.removeItem("teach_grade");
      localStorage.removeItem("teach_assessmentStyle");
      localStorage.removeItem("teach_numQuestions");
      localStorage.removeItem("teach_questionTypes");

      setGeneratedQuestions([]);
      setGenerationMode("pdf_only");
      setContextText("");
      setDifficulty("mixed");
      setTopic("");
      setSyllabus("CBSE");
      setGrade("5th Grade");
      setAssessmentStyle("standard");
      setNumQuestions(10);
      setQuestionTypes({
        multiple_choice: true,
        true_false: true,
        short_answer: false,
        diagram_mcq: false,
        diagram_short_answer: false,
      } as any);
      setFiles([]);
    }
  };

  const uploadPendingImages = async (
    questions: Question[],
    authToken: string,
  ): Promise<Question[]> => {
    return Promise.all(
      questions.map(async (q) => {
        if (!q.imagePending || !q.imageUrl) return q;
        try {
          const res = await fetch("/api/teacher/upload-image", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ base64: q.imageUrl }),
          });
          const data = await res.json();
          if (data.success && data.url) {
            return { ...q, imageUrl: data.url, imagePending: false };
          }
        } catch (err) {
          console.warn(
            "[Upload pending image] failed for question:",
            q.id,
            err,
          );
        }
        return q;
      }),
    );
  };

  const handleReplaceImage = (idx: number, file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setGeneratedQuestions((prev) => {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          imageUrl: base64,
          imagePending: true,
          imageGenerating: false,
        };
        return updated;
      });
      setEditingImageIdx((prev) => ({ ...prev, [idx]: false }));
    };
    reader.readAsDataURL(file);
  };

  const handleRegenerateImage = async (idx: number) => {
    const q = generatedQuestions[idx];
    setGeneratedQuestions((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], imageGenerating: true };
      return updated;
    });
    try {
      const imgRes = await fetch("/api/teacher/generate-diagram-image", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("teacherToken")}` },
        body: JSON.stringify({
          questionText: q.question,
          context: contextText,
        }),
      });
      const imgData = await imgRes.json();
      setGeneratedQuestions((prev) => {
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          imageGenerating: false,
          imageUrl: imgData.success ? imgData.base64 : updated[idx].imageUrl,
          imagePending: imgData.success ? true : updated[idx].imagePending,
        };
        return updated;
      });
    } catch {
      setGeneratedQuestions((prev) => {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], imageGenerating: false };
        return updated;
      });
    }
  };

  const isDiagramType = (type: string) =>
    type === "diagram_mcq" || type === "diagram_short_answer";

  const handleNewQuestionImageUpload = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setNewQuestionForm((prev: any) => ({
        ...prev,
        imageUrl: base64,
        imagePending: true,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handlePrint = () => {
    setShowPrintConfigModal(false);
    setTimeout(() => window.print(), 300);
  };

  const updateQuestion = (idx: number, field: string, value: any) => {
    const updated = [...generatedQuestions];
    (updated[idx] as any)[field] = value;
    setGeneratedQuestions(updated);
  };
  const updateOption = (qIdx: number, optIdx: number, val: string) => {
    const updated = [...generatedQuestions];
    updated[qIdx].options[optIdx] = val;
    setGeneratedQuestions(updated);
  };
  const removeQuestion = (idx: number) => setGeneratedQuestions(generatedQuestions.filter((_, i) => i !== idx));
  
  const addQuestion = () => {
    if (newQuestionForm) {
      setNewQuestionError("Please fill and save the current draft form first.");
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
    if (!newQuestionForm) return;
    if (!newQuestionForm.question.trim()) {
      setNewQuestionError("Please enter the question text.");
      return;
    }
    
    if (newQuestionForm.type === "multiple_choice" || newQuestionForm.type === "diagram_mcq") {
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
    } else if (newQuestionForm.type === "short_answer" || newQuestionForm.type === "diagram_short_answer") {
      if (!newQuestionForm.correctAnswer.trim()) {
        setNewQuestionError("Please enter the correct answer.");
        return;
      }
    }

    const newQs = [...generatedQuestions, {
      id: Date.now().toString(),
      type: newQuestionForm.type,
      question: newQuestionForm.question.trim(),
      options: (newQuestionForm.type === "multiple_choice" || newQuestionForm.type === "diagram_mcq") 
        ? newQuestionForm.options.map((o: string) => o.trim()) 
        : newQuestionForm.type === "true_false" 
          ? ["True", "False"] 
          : [],
      correctAnswer: newQuestionForm.correctAnswer.trim(),
      explanation: (newQuestionForm.explanation || "").trim(),
      imageUrl: newQuestionForm.imageUrl,
      imagePending: newQuestionForm.imagePending
    }];

    setGeneratedQuestions(newQs);
    setNewQuestionForm(null);
    setNewQuestionError(null);
  };

  return (
    <div className="p-8 space-y-8 animate-in fade-in slide-in-from-bottom duration-300">
      <div className="no-print">
        <h2 className="text-3xl font-semibold text-gray-900">AI Question Bank Generator</h2>
        <p className="text-sm text-gray-600 mt-1">
          Upload course syllabi, textbooks, or notes. The AI parses the document and builds a custom exam.
        </p>
      </div>

      <div
        className="grid lg:grid-cols-5 gap-8 items-start"
        style={formHeight ? { height: `${formHeight}px` } : undefined}
      >
        {/* LEFT: Config Panel */}
        <div className="lg:col-span-2 space-y-6 no-print">
          <form ref={formRef} onSubmit={handleGenerate} className="space-y-6">
            {/* Generation Mode Selector */}
            <div className="bg-white border border-gray-200 shadow-sm p-5 space-y-3 rounded-xl">
              <label className="text-2xs font-medium text-gray-500 block">
                Generation Mode
              </label>
              <div className="grid grid-cols-3 gap-2 bg-gray-50 p-1 border border-gray-200 rounded-lg">
                {[
                  { id: "pdf_only", label: "PDF Only", icon: FileText },
                  { id: "pdf_context", label: "PDF + Context", icon: Zap },
                  { id: "text_only", label: "Text Only", icon: Sliders }
                ].map((mode) => {
                  const Icon = mode.icon;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setGenerationMode(mode.id as any);
                        setGeneratorError(null);
                      }}
                      className={`flex flex-col items-center gap-1.5 py-2.5 px-1 text-2xs font-medium transition-all ${
                        generationMode === mode.id
                          ? "bg-brand-600 text-white shadow-sm"
                          : "text-gray-500 hover:text-gray-800 hover:bg-gray-100"
                      }`}
                    >
                      <Icon size={14} />
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* File Upload - shown for Document-based modes */}
            {generationMode !== "text_only" && (
              <div className="bg-white border border-gray-200 shadow-sm p-6 space-y-4 rounded-xl">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <FileText size={16} className="text-brand-600" />
                    <h3 className="text-sm font-semibold text-gray-900">Source Documents</h3>
                  </div>
                  <span className="text-2xs text-gray-500 font-medium">{files.length} uploaded</span>
                </div>
                
                <label className="border-2 border-dashed border-gray-200 hover:border-brand-500 p-6 flex flex-col items-center gap-3 bg-gray-50 transition-colors cursor-pointer group relative rounded-xl">
                  <input
                    type="file"
                    multiple
                    accept=".pdf,.docx,.txt"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  <div className="h-12 w-12 bg-brand-50 border border-brand-100 flex items-center justify-center text-brand-600 group-hover:scale-110 transition-transform rounded-lg">
                    <UploadCloud size={24} />
                  </div>
                  <div className="text-center">
                    <p className="font-medium text-gray-700 text-sm">Click or drag files here</p>
                    <p className="text-2xs text-gray-500 mt-1">PDF, DOCX, or TXT (Supports multiple)</p>
                  </div>
                </label>

                {files.length > 0 && (
                  <div className="space-y-2 pt-2">
                    {files.map((f, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between bg-white border border-gray-200 px-3 py-2 text-xs rounded-lg"
                      >
                        <div className="flex items-center gap-2 truncate max-w-[200px]">
                          <FileText size={13} className="text-brand-600 shrink-0" />
                          <span className="font-medium text-brand-600 truncate">{f.name}</span>
                          <span className="text-2xs text-gray-500 shrink-0">({(f.size / 1024).toFixed(1)} KB)</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(idx)}
                          className="text-gray-500 hover:text-red-600 transition-colors p-1"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Custom Context / Text Instructions */}
            {generationMode !== "pdf_only" && (
              <div className="bg-white border border-gray-200 shadow-sm p-6 space-y-4 rounded-xl">
                <div className="flex items-center gap-2">
                  <Sliders size={16} className="text-brand-600" />
                  <h3 className="text-sm font-semibold text-gray-900">Contextual Instructions</h3>
                </div>
                
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-500">
                    What should the AI focus on?
                  </label>
                  <textarea
                    required
                    value={contextText}
                    onChange={(e) => setContextText(e.target.value)}
                    placeholder={
                      generationMode === "pdf_context"
                        ? "e.g., 'Generate questions only from pages 5 to 10.' or 'Focus only on the grammar section.'"
                        : "e.g., 'Generate 50 assessment questions under the topic of vocabulary for 5th grade students aligned with the Puducherry CBSE syllabus.'"
                    }
                    rows={4}
                    className="w-full bg-white border border-gray-300 px-4 py-3 text-sm text-gray-800 outline-none focus:border-brand-600 transition-all placeholder:text-gray-500 resize-none font-medium"
                  />
                  <p className="text-2xs text-gray-500 italic">
                    {generationMode === "pdf_context"
                      ? "💡 Tip: You can reference specific pages (e.g. 'pages 2-4') or key subtopics within the uploaded document."
                      : "💡 Tip: Mention specific syllabus, level, and concepts to achieve accurate, high-quality standalone questions."}
                  </p>
                </div>
              </div>
            )}

            {/* Target Alignment Options Accordion */}
            {generationMode !== "pdf_only" && (
              <div className="bg-white border border-gray-200 shadow-sm p-6 space-y-4 rounded-xl">
                <button
                  type="button"
                  onClick={() => setShowAdvanced(!showAdvanced)}
                  className="flex items-center justify-between w-full text-left outline-none"
                >
                  <div className="flex items-center gap-2">
                    <Sliders size={16} className="text-brand-600" />
                    <h3 className="text-sm font-semibold text-gray-900">Target Alignment Options</h3>
                  </div>
                  <span className="text-2xs text-brand-600 font-medium hover:underline">
                    {showAdvanced ? "Hide Options" : "Show Options"}
                  </span>
                </button>

                {showAdvanced && (
                  <div className="space-y-4 pt-2 border-t border-gray-200 animate-in fade-in duration-200">
                    <div className="grid grid-cols-2 gap-3">
                      {/* Difficulty */}
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-gray-500">Difficulty</label>
                        <select
                           value={difficulty}
                           onChange={(e) => setDifficulty(e.target.value)}
                           className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-brand-600 font-medium"
                        >
                          <option value="mixed">Mixed Difficulty</option>
                          <option value="easy">Easy / Recall</option>
                          <option value="medium">Medium / Conceptual</option>
                          <option value="hard">Hard / Critical Thinking</option>
                        </select>
                      </div>

                      {/* Grade */}
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-gray-500">Grade Level</label>
                        <select
                          value={grade}
                          onChange={(e) => setGrade(e.target.value)}
                          className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-brand-600 font-medium"
                        >
                          {["1st Grade", "2nd Grade", "3rd Grade", "4th Grade", "5th Grade", "6th Grade", "7th Grade", "8th Grade", "9th Grade", "10th Grade", "11th Grade", "12th Grade"].map((g) => (
                            <option key={g} value={g}>{g}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {/* Syllabus */}
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-gray-500">Syllabus / Board</label>
                        <input
                          type="text"
                          value={syllabus}
                          onChange={(e) => setSyllabus(e.target.value)}
                          placeholder="e.g. CBSE / State Board"
                          className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-brand-600 font-medium"
                        />
                      </div>

                      {/* Assessment Style */}
                      <div className="space-y-1">
                        <label className="text-2xs font-medium text-gray-500">Style</label>
                        <select
                          value={assessmentStyle}
                          onChange={(e) => setAssessmentStyle(e.target.value)}
                          className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-brand-600 font-medium"
                        >
                          <option value="standard">Standard Exam</option>
                          <option value="concept_focused">Concept Focused</option>
                          <option value="application_based">Application Based</option>
                          <option value="hots">HOTS (Higher-Order Thinking)</option>
                        </select>
                      </div>
                    </div>

                    {/* Topic */}
                    <div className="space-y-1">
                      <label className="text-2xs font-medium text-gray-500">Topic / Subject Category</label>
                      <input
                        type="text"
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                        placeholder="e.g. Biology - Photosynthesis"
                        className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-800 outline-none focus:border-brand-600 font-medium"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Config */}
            <div className="bg-white border border-gray-200 shadow-sm p-6 space-y-5 rounded-xl">
              <div className="flex items-center gap-2 mb-1">
                <Sliders size={16} className="text-brand-600" />
                <h3 className="text-sm font-semibold text-gray-900">Generator Configuration</h3>
              </div>

              <div className="space-y-2">
                <label className="text-2xs font-medium text-gray-500">
                  Number of Questions: <span className="text-gray-900 font-semibold">{numQuestions}</span>
                </label>
                <input
                  type="range" min={5} max={30} value={numQuestions}
                  onChange={(e) => setNumQuestions(parseInt(e.target.value))}
                  className="w-full accent-brand-600"
                />
                <div className="flex justify-between text-2xs text-gray-500"><span>5</span><span>30</span></div>
              </div>
              <div className="space-y-2">
                <label className="text-2xs font-medium text-gray-500">Question Types</label>
                {[
                  { key: "multiple_choice", label: "Multiple Choice (MCQ)" },
                  { key: "true_false", label: "True / False" },
                  { key: "short_answer", label: "Short Answer Prompts" },
                  {
                    key: "diagram_mcq",
                    label: "Diagram-Based MCQ (AI Image Generated)",
                    badge: "NEW",
                    badgeColor:
                      "bg-brand-100 text-brand-700 border-brand-200",
                  },
                  {
                    key: "diagram_short_answer",
                    label: "Diagram-Based Short Answer (AI Image Generated)",
                    badge: "NEW",
                    badgeColor:
                      "bg-brand-100 text-brand-700 border-brand-200",
                  },
                ].map(({ key, label, badge, badgeColor }) => (
                  <label key={key} className="flex items-center gap-3 cursor-pointer group">
                    <div
                      onClick={() => setQuestionTypes({ ...questionTypes, [key]: !(questionTypes as any)[key] })}
                      className={`h-5 w-5 border-2 flex items-center justify-center transition-all cursor-pointer rounded-md ${
                        (questionTypes as any)[key] ? "bg-brand-600 border-brand-600 text-white" : "border-gray-200 bg-transparent"
                      }`}
                    >
                      {(questionTypes as any)[key] && <CheckCircle size={12} className="text-white" />}
                    </div>
                    <span className="text-xs text-gray-700 group-hover:text-gray-900 transition-colors flex-1">{label}</span>
                    {badge && (
                      <span
                        className={`text-2xs font-medium px-1.5 py-0.5 border rounded-sm ${badgeColor}`}
                      >
                        {badge}
                      </span>
                    )}
                  </label>
                ))}

                {(questionTypes.diagram_mcq ||
                  questionTypes.diagram_short_answer) && (
                  <div className="mt-2 p-3 bg-brand-50 border border-brand-200 flex items-start gap-2 rounded-lg">
                    <ImageIcon
                      size={13}
                      className="text-brand-600 shrink-0 mt-0.5"
                    />
                    <p className="text-2xs text-brand-700 font-medium leading-relaxed">
                      Diagram questions will automatically generate a relevant
                      educational illustration using AI. Images are saved to
                      Cloudinary when you save the assessment.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {generatorError && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 text-xs text-red-600 rounded-lg">
                <AlertCircle size={14} className="shrink-0 mt-0.5" />
                <span>{generatorError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={
                generatorLoading ||
                (generationMode === "pdf_only" && files.length === 0) ||
                (generationMode === "pdf_context" && (files.length === 0 || !contextText.trim())) ||
                (generationMode === "text_only" && !contextText.trim())
              }
              className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed py-4 font-semibold text-sm flex items-center justify-center gap-2 transition-all shadow-sm text-white animate-in"
            >
              {generatorLoading ? (
                <>
                  <Spinner size={16} className="text-white" /> 
                  {generationMode === "text_only" ? "Generating Questions..." : "Processing Documents..."}
                </>
              ) : (
                <>
                  <Zap size={16} /> 
                  Generate questions
                </>
              )}
            </button>
          </form>
        </div>

        {/* RIGHT: Generated Questions Preview */}
        <div className="lg:col-span-3 space-y-6 print-page relative h-full overflow-y-auto custom-scrollbar bg-white border border-gray-200 px-6 pb-6 space-y-4 shadow-sm rounded-xl">
          {/* Print Watermark */}
          <div className="print-watermark-container">
            <img src={LOGO_SRC} className="print-watermark-image" alt="Watermark" />
          </div>

          {/* Print Styles */}
          <style>{`
            .print-watermark-container {
              display: none;
            }
            @media print {
              html, body {
                background: white !important;
                color: black !important;
                height: auto !important;
                overflow: visible !important;
              }
              aside, .no-print, button, .screen-only-absolute, .screen-only-fixed {
                display: none !important;
              }
              .flex-1, .min-h-screen, .h-screen, .overflow-y-auto {
                height: auto !important;
                overflow: visible !important;
                position: relative !important;
                background: transparent !important;
                padding: 0 !important;
                margin: 0 !important;
              }
              .print-page {
                width: 100% !important;
                max-width: 100% !important;
                padding: 0 !important;
                margin: 0 !important;
                background: transparent !important;
                color: black !important;
                position: relative !important;
              }
              .print-watermark-container {
                display: flex !important;
                position: fixed !important;
                top: 0 !important;
                left: 0 !important;
                right: 0 !important;
                bottom: 0 !important;
                justify-content: center !important;
                align-items: center !important;
                z-index: -10 !important;
                pointer-events: none !important;
                opacity: 0.08 !important;
              }
              .print-watermark-image {
                width: 320px !important;
                height: 320px !important;
                object-fit: contain !important;
              }
            }
          `}</style>

          {/* Print-Only Headers */}
          {activePrintMode === "pdf" && (
            <div className="hidden print:block mb-8 border-b-2 border-gray-900 pb-4 text-gray-900">
              {/* School Name at the very top, centered */}
              {printConfig.schoolName && (
                <div className="text-center font-semibold text-lg mb-4 border-b border-gray-200 pb-2">
                  {printConfig.schoolName}
                </div>
              )}
              
              {/* Three Column Top Row */}
              <div className="grid grid-cols-3 items-center gap-4 text-xs font-semibold">
                {/* Left Column: Date */}
                <div className="text-left text-gray-700">
                  <span className="block font-medium text-gray-500 text-2xs">Date</span>
                  <span className="text-gray-900 font-medium text-2xs mt-0.5 block">{printConfig.date}</span>
                </div>
                
                {/* Center Column: Title, and Subject & Lesson below */}
                <div className="text-center space-y-1">
                  <h1 className="text-xl font-semibold text-gray-900 leading-tight">
                    {printConfig.assessmentName}
                  </h1>
                  <p className="text-2xs text-gray-600 font-medium">
                    {printConfig.subject}{printConfig.lesson ? ` · ${printConfig.lesson}` : ""}
                  </p>
                </div>
                
                {/* Right Column: Duration */}
                <div className="text-right text-gray-700">
                  <span className="block font-medium text-gray-500 text-2xs">Duration</span>
                  <span className="text-gray-900 font-medium text-2xs mt-0.5 block">{printConfig.duration}</span>
                </div>
              </div>

              <div className="mt-6 text-2xs text-gray-500 italic leading-relaxed border-l-2 border-gray-200 pl-3">
                Instructions: Read all questions carefully. Select the most appropriate option or provide a clear and concise response in the designated spaces.
              </div>
            </div>
          )}

          {activePrintMode === "print" && (
            <div className="hidden print:block mb-8 border-b-2 border-gray-900 pb-4 text-gray-900">
              {/* School Name */}
              {printConfig.schoolName && (
                <div className="text-center font-semibold text-xl mb-2">
                  {printConfig.schoolName}
                </div>
              )}
              
              <div className="flex justify-between items-start border-t border-gray-200 pt-3 mt-2">
                <div>
                  <h1 className="text-2xl font-semibold text-gray-900 leading-tight">
                    {printConfig.assessmentName}
                  </h1>
                  <p className="text-xs text-gray-600 mt-1 font-semibold">
                    {printConfig.subject}{printConfig.lesson ? ` · ${printConfig.lesson}` : ""}
                  </p>
                </div>
                <div className="text-right text-xs text-gray-500">
                  <p className="font-medium text-gray-900">Achariya Educator Platform</p>
                  <p className="mt-0.5">{printConfig.date}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 mt-6 p-4 bg-gray-50 rounded-xl border border-gray-200 text-xs text-gray-900">
                <div>
                  <span className="font-medium text-gray-500 text-2xs block">Subject Category</span>
                  <span className="text-gray-800 font-medium text-2xs mt-0.5 block">{printConfig.subject || "General"}</span>
                </div>
                <div>
                  <span className="font-medium text-gray-500 text-2xs block">Duration Allowance</span>
                  <span className="text-gray-800 font-medium text-2xs mt-0.5 block">{printConfig.duration}</span>
                </div>
                <div>
                  <span className="font-medium text-gray-500 text-2xs block">Difficulty Level</span>
                  <span className="text-gray-800 font-medium text-2xs mt-0.5 block">{difficulty}</span>
                </div>
              </div>

              <div className="mt-6 text-2xs text-gray-500 italic leading-relaxed border-l-2 border-gray-200 pl-3">
                Instructions: Read all questions carefully. Select the most appropriate option or provide a clear and concise response in the designated spaces.
              </div>
            </div>
          )}

          <div className="flex items-center justify-end no-print border-b absolute border-gray-200 py-4 sticky bg-white z-10">
            {generatedQuestions.length > 0 && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addQuestion}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-gray-50 text-xs font-medium text-gray-700 border border-gray-300 transition-all cursor-pointer"
                >
                  <Plus size={12} /> Add Question
                </button>
                
                <button
                  type="button"
                  onClick={() => openPrintModal("print")}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-gray-700 px-4 py-2 text-xs font-medium transition-all cursor-pointer rounded-lg"
                >
                  <Printer size={12} /> Print Exam
                </button>

                <button
                  type="button"
                  onClick={() => openPrintModal("pdf")}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 text-emerald-600 px-4 py-2 text-xs font-medium transition-all cursor-pointer rounded-lg"
                >
                  <FileDown size={12} /> Export PDF
                </button>

                <button
                  type="button"
                  onClick={handleDiscardAssessment}
                  className="bg-red-50 border border-red-200 hover:bg-red-100 text-red-600 px-4 py-2 text-xs font-medium transition-all flex items-center gap-1.5 shadow-sm cursor-pointer rounded-lg"
                >
                  <Trash2 size={12} /> Discard
                </button>

                <button
                  type="button"
                  onClick={() => openSaveModal()}
                  className="bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-xs font-medium transition-all flex items-center gap-1.5 shadow-sm cursor-pointer rounded-lg"
                >
                  <Save size={12} /> Save Assessment
                </button>
              </div>
            )}
          </div>

          {generatorLoading ? (
            <div className="bg-white border border-gray-200 p-16 text-center text-gray-500 h-1/2 flex flex-col items-center justify-start space-y-6 no-print shadow-sm min-h-[350px] rounded-xl">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <TimerIcon/>
                <span className="text-gray-900 font-semibold">
                  Please Wait, It May Take Few Minutes...
                </span>
              </h3>
              <Loader variant="inline" message="Formulating questions..." className="scale-150 py-8" />
              <div className="space-y-2 max-w-md">
                <p className="text-2xs font-medium text-brand-600 flex items-end mx-auto justify-center gap-1">
                 <Lightbulb size={18}/> Did you know?
                </p>
                <p className="text-xs text-gray-700 leading-relaxed font-medium italic text-center">
                  "{currentFact}"
                </p>
              </div>
            </div>
          ) : generatedQuestions.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-200 h-full flex flex-col items-center justify-center p-8 text-center gap-4 text-gray-500 shadow-sm rounded-xl">
              <div className="h-16 w-16 bg-gray-50 border border-gray-200 flex items-center justify-center text-gray-500 rounded-lg">
                <Zap size={32} className="text-gray-500" />
              </div>
              <div>
                <p className="font-semibold text-gray-700 text-base">
                  {generationMode === "pdf_only" && "Upload documents to begin"}
                  {generationMode === "pdf_context" && "Upload documents & add instructions"}
                  {generationMode === "text_only" && "Provide text instructions to generate"}
                </p>
                <p className="text-xs text-gray-500 max-w-[280px] mx-auto mt-2">
                  {generationMode === "pdf_only" && "The AI will extract key syllabus facts and build your comprehensive exam bank."}
                  {generationMode === "pdf_context" && "Combine reference literature with your specific focal points and page ranges."}
                  {generationMode === "text_only" && "Standalone AI generation tailored by syllabus, difficulty, grade, and topic."}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
              {/* New Question Draft Form at the top */}
              {newQuestionForm && (
                <div className="bg-white border border-brand-200 p-5 space-y-4 shadow-md rounded-xl">
                  <div className="flex items-center justify-between border-b border-gray-200 pb-3">
                    <span className="text-xs font-medium text-brand-600">Draft New Question</span>
                    <button onClick={() => { setNewQuestionForm(null); setNewQuestionError(null); }} className="p-1 text-gray-500 hover:text-gray-600 transition-colors">
                      <X size={14} />
                    </button>
                                  {/* Question Type Options */}
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-500">Question Type</label>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { val: "multiple_choice", label: "Multiple Choice" },
                        { val: "true_false", label: "True / False" },
                        { val: "short_answer", label: "Short Answer" },
                        { val: "diagram_mcq", label: "Diagram MCQ" },
                        { val: "diagram_short_answer", label: "Diagram Short Answer" }
                      ].map((t) => (
                        <button
                          key={t.val}
                          type="button"
                          onClick={() => {
                            setNewQuestionForm({
                              ...newQuestionForm,
                              type: t.val,
                              options: (t.val === "multiple_choice" || t.val === "diagram_mcq") ? ["", "", "", ""] : t.val === "true_false" ? ["True", "False"] : [],
                              correctAnswer: t.val === "true_false" ? "True" : "",
                              imageUrl: isDiagramType(t.val) ? newQuestionForm.imageUrl : undefined,
                              imagePending: isDiagramType(t.val) ? newQuestionForm.imagePending : false,
                            });
                            setNewQuestionError(null);
                          }}
                          className={`px-3 py-1.5 text-xs font-medium border transition-all ${
                            newQuestionForm.type === t.val
                              ? "bg-brand-600 border-brand-600 text-white"
                              : "bg-gray-50 border-gray-200 text-gray-600 hover:text-gray-900"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>    </div>

                  {/* Question Text */}
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-500">Question Text</label>
                    <textarea
                      value={newQuestionForm.question}
                      onChange={(e) => setNewQuestionForm({ ...newQuestionForm, question: e.target.value })}
                      placeholder="Type the question..."
                      rows={2}
                      className="w-full bg-white border border-gray-300 px-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-brand-600 resize-none"
                    />
                  </div>

                  {/* Diagram image upload for manual question */}
                  {isDiagramType(newQuestionForm.type) && (
                    <div className="space-y-2">
                      <label className="text-2xs font-medium text-gray-500 flex items-center gap-1.5">
                        <ImageIcon size={11} className="text-brand-600" />{" "}
                        Diagram Image
                        <span className="text-gray-500 normal-case font-normal">
                          (upload or generate)
                        </span>
                      </label>

                      {newQuestionForm.type === "diagram_mcq" && (
                        <div className="space-y-1.5 border border-gray-200 p-3 bg-gray-50 rounded-lg">
                          <label className="text-2xs font-medium text-gray-500 block">
                            Backup image (optional)
                          </label>
                          <input
                            type="text"
                            placeholder="Paste image link (starts with http/https)..."
                            value={
                              newQuestionForm.imageUrl &&
                              !newQuestionForm.imageUrl.startsWith("data:")
                                ? newQuestionForm.imageUrl
                                : ""
                            }
                            onChange={(e) => {
                              const url = e.target.value;
                              if (url.trim() === "") {
                                setNewQuestionForm({
                                  ...newQuestionForm,
                                  imageUrl: undefined,
                                  imagePending: false,
                                });
                              } else if (
                                url.startsWith("http://") ||
                                url.startsWith("https://")
                              ) {
                                setNewQuestionForm({
                                  ...newQuestionForm,
                                  imageUrl: url.trim(),
                                  imagePending: false,
                                });
                              }
                            }}
                            className="w-full bg-white border border-gray-300 px-3 py-1.5 text-xs text-gray-900 font-medium outline-none focus:border-brand-600 rounded-lg"
                          />
                        </div>
                      )}

                      {newQuestionForm.imageUrl ? (
                        <div className="relative group">
                          <img
                            src={newQuestionForm.imageUrl}
                            alt="Diagram preview"
                            className="w-full max-h-40 object-contain border border-brand-200 bg-brand-50/30 rounded-lg"
                          />
                          <label className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-white border border-gray-200 text-gray-600 hover:text-brand-600 p-1.5 shadow-sm cursor-pointer transition-opacity rounded-xl">
                            <UploadCloud size={11} />
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleNewQuestionImageUpload(f);
                              }}
                            />
                          </label>
                        </div>
                      ) : (
                        <label className="border-2 border-dashed border-brand-300 hover:border-brand-500 p-5 flex flex-col items-center gap-2 bg-brand-50/30 cursor-pointer transition-colors rounded-xl">
                          <UploadCloud
                            size={20}
                            className="text-brand-400"
                          />
                          <p className="text-xs text-brand-600 font-medium">
                            Upload diagram image
                          </p>
                          <p className="text-2xs text-gray-500">
                            PNG, JPG, GIF, WebP
                          </p>
                          <input
                            ref={newImageInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleNewQuestionImageUpload(f);
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {/* Options & Correct Answer fields based on type */}
                  {(newQuestionForm.type === "multiple_choice" || newQuestionForm.type === "diagram_mcq") && (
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
                              className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-700 outline-none focus:border-brand-600"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5 mt-2">
                        <label className="text-2xs font-medium text-gray-500">Correct Answer</label>
                        <select
                          value={newQuestionForm.correctAnswer}
                          onChange={(e) => setNewQuestionForm({ ...newQuestionForm, correctAnswer: e.target.value })}
                          className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-700 outline-none focus:border-brand-600"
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
                              name="gen_tf_answer"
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
                        className="w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-700 outline-none focus:border-brand-600"
                      />
                    </div>
                  )}

                  {/* Explanation */}
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-500">Explanation / Reasoning (Optional)</label>
                    <textarea
                      value={newQuestionForm.explanation || ""}
                      onChange={(e) => setNewQuestionForm({ ...newQuestionForm, explanation: e.target.value })}
                      placeholder="Explain why this answer is correct..."
                      rows={2}
                      className="w-full bg-gray-50 border border-gray-200 px-3 py-2 text-xs text-gray-600 outline-none resize-none italic focus:border-brand-600"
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
                      className="px-3 py-1.5 bg-gray-50 hover:bg-gray-100 text-xs font-medium text-gray-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveNewQuestion}
                      className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-xs font-medium text-white shadow-sm"
                    >
                      Save Question
                    </button>
                  </div>
                </div>
              )}

              {generatedQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  draggable={true}
                  onDragStart={(e) => {
                    setDraggedIndex(idx);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                  }}
                  onDrop={(e) => {
                    if (draggedIndex === null) return;
                    const updated = [...generatedQuestions];
                    const draggedItem = updated[draggedIndex];
                    updated.splice(draggedIndex, 1);
                    updated.splice(idx, 0, draggedItem);
                    setGeneratedQuestions(updated);
                    setDraggedIndex(null);
                  }}
                  className="bg-white border border-gray-200 p-5 space-y-3 relative transition-all hover:border-brand-500/40 shadow-sm print:bg-white print:border-gray-200 print:text-gray-900 print:shadow-none print:p-4 print:mb-4 print:page-break-inside-avoid rounded-xl"
                >
                  <div className="flex items-center justify-between gap-2 no-print">
                    <div className="flex items-center gap-2">
                      <div className="cursor-move p-1 text-gray-500 hover:text-gray-700" title="Drag to reorder">
                        <GripVertical size={14} />
                      </div>
                      <span className="h-6 w-6 bg-brand-50 border border-brand-100 text-brand-600 flex items-center justify-center font-medium text-2xs shrink-0 rounded-md">
                        {idx + 1}
                      </span>
                    </div>
                    <span className="text-2xs font-medium capitalize text-gray-500 flex-1">{q.type.replace(/_/g, " ")}</span>
                    {isDiagramType(q.type) && (
                      <span className="text-2xs font-medium bg-brand-100 text-brand-700 border border-brand-200 px-1.5 py-0.5 mr-2 rounded-sm">
                        Diagram
                      </span>
                    )}
                    <button onClick={() => removeQuestion(idx)} className="p-1 text-gray-500 hover:text-red-600 transition-colors">
                      <Trash2 size={13} />
                    </button>
                  </div>

                  {/* Diagram image section */}
                  {isDiagramType(q.type) && (
                    <div className="space-y-2 print:hidden">
                      {q.imageGenerating ? (
                        <div className="h-48 bg-brand-50 border border-brand-200 flex flex-col items-center justify-center gap-3 rounded-lg">
                          <ImageIcon size={28} className="text-brand-400" />
                          <p className="text-xs text-brand-600 font-medium">
                            Generating diagram with AI...
                          </p>
                        </div>
                      ) : q.imageUrl && !editingImageIdx[idx] ? (
                        <div className="relative group">
                          <img
                            src={q.imageUrl}
                            alt={`Diagram for question ${idx + 1}`}
                            className="w-full max-h-56 object-contain border border-gray-200 bg-gray-50 rounded-lg"
                          />
                          <div className="absolute top-2 right-2 flex gap-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => handleRegenerateImage(idx)}
                              className="bg-white border border-gray-300 text-gray-600 hover:text-brand-600 p-1.5 shadow-sm cursor-pointer rounded-lg"
                              title="Re-generate with AI"
                            >
                              <RefreshCw size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setEditingImageIdx((prev) => ({
                                  ...prev,
                                  [idx]: true,
                                }))
                              }
                              className="bg-white border border-gray-300 text-gray-600 hover:text-brand-600 p-1.5 shadow-sm cursor-pointer rounded-lg"
                              title="Edit Image URL or File"
                            >
                              <Edit2 size={11} />
                            </button>
                          </div>
                          {q.imagePending && (
                            <div className="absolute bottom-2 left-2 bg-amber-50 border border-amber-200 text-amber-700 text-2xs font-medium px-2 py-1 rounded-sm">
                              Will upload to Cloudinary on Save
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="border border-dashed border-brand-300 p-6 flex flex-col gap-3 bg-brand-50/10 rounded-xl">
                          <div className="flex justify-between items-center">
                            <div className="flex items-center gap-1.5">
                              <ImageIcon
                                size={22}
                                className="text-brand-400"
                              />
                              <p className="text-xs text-brand-600 font-medium">
                                {q.imageUrl
                                  ? "Modify Diagram Image"
                                  : "No image generated"}
                              </p>
                            </div>
                            {q.imageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingImageIdx((prev) => ({
                                    ...prev,
                                    [idx]: false,
                                  }))
                                }
                                className="text-2xs font-medium text-red-600 hover:text-red-900 transition-colors cursor-pointer"
                              >
                                Cancel Edit
                              </button>
                            )}
                          </div>
                          <div className="space-y-1.5">
                            <label className="text-2xs font-medium text-gray-500 block">
                              Backup image / Custom image
                            </label>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="Paste image link (starts with http/https)..."
                                value={
                                  q.imageUrl &&
                                  !q.imageUrl.startsWith("data:")
                                    ? q.imageUrl
                                    : ""
                                }
                                onChange={(e) => {
                                  const url = e.target.value;
                                  const updated = [...generatedQuestions];
                                  if (url.trim() === "") {
                                    updated[idx].imageUrl = undefined;
                                    updated[idx].imagePending = false;
                                  } else if (
                                    url.startsWith("http://") ||
                                    url.startsWith("https://")
                                  ) {
                                    updated[idx].imageUrl = url.trim();
                                    updated[idx].imagePending = false;
                                    setEditingImageIdx((prev) => ({
                                      ...prev,
                                      [idx]: false,
                                    }));
                                  }
                                  setGeneratedQuestions(updated);
                                }}
                                className="flex-1 bg-white border border-gray-300 px-3 py-1.5 text-xs text-gray-900 font-medium outline-none focus:border-brand-600 rounded-lg"
                              />
                              <label
                                className="bg-white border border-gray-200 text-gray-600 hover:text-brand-600 px-3 py-1.5 shadow-sm cursor-pointer flex items-center gap-1 text-xs font-medium animate-in duration-200 rounded-xl"
                                title="Upload custom image"
                              >
                                <UploadCloud size={14} />
                                <span>Upload</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleReplaceImage(idx, f);
                                  }}
                                />
                              </label>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Print-only Question Number and Type */}
                  <div className="hidden print:flex items-center gap-2 mb-2 text-gray-900">
                    <span className="text-xs font-medium text-gray-500">
                      Question {idx + 1} · {q.type.replace("_", " ")}
                    </span>
                  </div>

                  <textarea
                    value={q.question}
                    onChange={(e) => updateQuestion(idx, "question", e.target.value)}
                    rows={2}
                    className="w-full bg-white border border-gray-200 px-3 py-2 text-sm font-medium text-gray-900 outline-none focus:border-brand-600 resize-none print:hidden"
                  />
                  <p className="hidden print:block text-sm font-medium text-gray-900 leading-relaxed">
                    {q.question}
                  </p>

                  {q.imageUrl &&
                    !q.imageGenerating &&
                    isDiagramType(q.type) && (
                      <img
                        src={q.imageUrl}
                        alt={`Diagram ${idx + 1}`}
                        className="max-h-48 object-contain border border-gray-200 my-2 hidden print:block"
                      />
                    )}

                  {(q.type === "multiple_choice" || q.type === "diagram_mcq") && q.options?.length > 0 && (
                    <>
                      <div className="grid grid-cols-2 gap-2 print:hidden">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-center gap-2">
                            <span className="text-2xs font-medium text-brand-600 shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                            <input
                              value={opt}
                              onChange={(e) => updateOption(idx, optIdx, e.target.value)}
                              className="w-full bg-white border border-gray-200 px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-brand-600"
                            />
                          </div>
                        ))}
                      </div>
                      
                      <div className="hidden print:grid grid-cols-2 gap-4 mt-2 text-gray-900">
                        {q.options.map((opt, optIdx) => (
                          <div key={optIdx} className="flex items-start gap-2 text-xs">
                            <span className="font-semibold text-gray-700">{String.fromCharCode(65 + optIdx)}.</span>
                            <span className="text-gray-800">{opt}</span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {/* Correct Answer and Explanation print wrapper */}
                  <div className={`space-y-2 mt-3 ${!printConfig.includeAnswers ? "print:hidden" : ""}`}>
                    {/* Screen edit controls (hidden on print) */}
                    <div className="space-y-1.5 print:hidden">
                      <label className="text-2xs font-medium text-brand-600">Correct Answer</label>
                      <input
                        value={q.correctAnswer}
                        onChange={(e) => updateQuestion(idx, "correctAnswer", e.target.value)}
                        className="w-full bg-emerald-50/50 border border-emerald-200 px-3 py-1.5 text-xs text-brand-800 outline-none focus:border-brand-600"
                      />
                    </div>

                    {q.explanation !== undefined && (
                      <div className="space-y-1.5 print:hidden">
                        <label className="text-2xs font-medium text-gray-500">Explanation</label>
                        <textarea
                          value={q.explanation}
                          onChange={(e) => updateQuestion(idx, "explanation", e.target.value)}
                          rows={2}
                          className="w-full bg-gray-50 border border-gray-200 px-3 py-1.5 text-xs text-gray-600 outline-none focus:border-brand-600 resize-none italic"
                        />
                      </div>
                    )}

                    {/* Print-only Answers & Explanations */}
                    <div className="hidden print:block p-3 bg-gray-50 border border-gray-200 space-y-1.5 text-xs text-gray-900 rounded-lg">
                      <p className="font-semibold text-emerald-700">
                        ✔ Correct Answer: <span className="text-gray-900 font-semibold">{q.correctAnswer}</span>
                      </p>
                      {q.explanation && (
                        <p className="text-2xs text-gray-600 italic leading-relaxed">
                          <span className="font-medium text-2xs not-italic text-gray-500 block mb-0.5">Explanation / Reasoning</span>
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {/* Last Page PDF Footer / Generated By Sign */}
              {activePrintMode === "pdf" && printConfig.generatedBy && printConfig.generatedBy.trim() !== "" && (
                <div className="hidden print:block mt-16 pt-4 border-t border-gray-200/60 text-right opacity-45 text-2xs font-medium text-gray-900">
                  Generated by: {printConfig.generatedBy.trim()}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Save Modal */}
      {showSaveModal && (
        <div className="fixed inset-0 z-50 bg-gray-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-gray-200 w-full max-w-lg p-8 space-y-6 shadow-lg overflow-y-auto max-h-[90vh] rounded-xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-xl font-semibold text-gray-900">Save Assessment</h3>
                <p className="text-2xs text-gray-500 mt-0.5">Commit assessment details to database</p>
              </div>
              <button onClick={() => setShowSaveModal(false)} className="p-2 hover:bg-gray-100 text-gray-500 cursor-pointer rounded-lg"><X size={16} /></button>
            </div>

            {generatedQuestions.some((q) => q.imagePending) && (
              <div className="flex items-start gap-2 p-3 bg-brand-50 border border-brand-200 text-xs text-brand-700 font-medium rounded-lg">
                <ImageIcon size={13} className="shrink-0 mt-0.5" />
                <span>
                  <strong>
                    {generatedQuestions.filter((q) => q.imagePending).length}
                  </strong>{" "}
                  diagram image(s) will be uploaded to Cloudinary when you save.
                </span>
              </div>
            )}

            <form onSubmit={handleSaveAssessment} className="space-y-4">
              {/* Assessment Name */}
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-600 block">Assessment Name</label>
                <input
                  type="text"
                  required
                  value={printConfig.assessmentName}
                  onChange={(e) => setPrintConfig({ ...printConfig, assessmentName: e.target.value })}
                  placeholder="e.g. Chapter 3 Biology Quiz"
                  className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                />
              </div>

              {/* School Name select dropdown */}
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-600 block">School Name</label>
                <CampusSelect value={printConfig.schoolName} onChange={(schoolName) => setPrintConfig({ ...printConfig, schoolName })} extra={GROUP_NAME} />
              </div>

              {/* Subject & Lesson */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-600 block">Subject</label>
                  <input
                    type="text"
                    required
                    value={printConfig.subject}
                    onChange={(e) => setPrintConfig({ ...printConfig, subject: e.target.value })}
                    placeholder="e.g. Biology"
                    className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-600 block flex justify-between">
                    <span>Lesson</span>
                    <span className="text-2xs text-gray-500 font-normal">Optional</span>
                  </label>
                  <input
                    type="text"
                    value={printConfig.lesson}
                    onChange={(e) => setPrintConfig({ ...printConfig, lesson: e.target.value })}
                    placeholder="e.g. Cell Division"
                    className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                  />
                </div>
              </div>

              {/* Date & Day and Grade & Duration Grid */}
              <div className="grid grid-cols-2 gap-4">
                {/* Left Column: Date & Day Stack */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Date</label>
                    <input
                      type="text"
                      required
                      value={printConfig.date}
                      onChange={(e) => setPrintConfig({ ...printConfig, date: e.target.value })}
                      placeholder="e.g. 21/05/2026"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Day</label>
                    <input
                      type="text"
                      required
                      value={printConfig.day}
                      onChange={(e) => setPrintConfig({ ...printConfig, day: e.target.value })}
                      placeholder="e.g. Thursday"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                </div>

                {/* Right Column: Grade & Duration Stack */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Grade</label>
                    <input
                      type="text"
                      required
                      value={printConfig.grade}
                      onChange={(e) => setPrintConfig({ ...printConfig, grade: e.target.value })}
                      placeholder="e.g. 5th Grade"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Duration</label>
                    <input
                      type="text"
                      required
                      value={printConfig.duration}
                      onChange={(e) => setPrintConfig({ ...printConfig, duration: e.target.value })}
                      placeholder="e.g. 30 Minutes"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Generated By */}
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-600 block flex justify-between">
                  <span>Generated By</span>
                  <span className="text-2xs text-gray-500 font-normal">Optional</span>
                </label>
                <input
                  type="text"
                  value={printConfig.generatedBy}
                  onChange={(e) => setPrintConfig({ ...printConfig, generatedBy: e.target.value })}
                  placeholder="e.g. Mr. Rajesh Kumar"
                  className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                />
              </div>

              <SharingField panel="teacher" value={sharing} onChange={setSharing} />

              {saveError && <p className="text-xs text-red-600 flex items-center gap-1"><AlertCircle size={12} />{saveError}</p>}

              <button type="submit" disabled={saveLoading}
                className="w-full bg-brand-600 hover:bg-brand-700 disabled:opacity-50 py-3.5 font-medium text-sm flex items-center justify-center gap-2 transition-all text-white cursor-pointer rounded-lg"
              >
                {saveLoading ? <><Spinner size={14} /> Saving...</> : <><Save size={14} /> Save to Database</>}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print / Export Config Modal */}
      {showPrintConfigModal && (
        <div className="fixed inset-0 z-50 bg-gray-950/60 flex items-center justify-center p-4 no-print animate-in fade-in duration-200">
          <div className="bg-white border border-gray-200 w-full max-w-lg p-8 space-y-6 shadow-lg overflow-y-auto max-h-[90vh] rounded-xl">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900">
                  {activePrintMode === "pdf" ? "Export Assessment as PDF" : "Print Assessment Exam"}
                </h3>
                <p className="text-2xs text-gray-500 mt-0.5">Configure exam print layout fields</p>
              </div>
              <button
                onClick={() => setShowPrintConfigModal(false)}
                type="button"
                className="p-2 hover:bg-gray-100 text-gray-500 transition-colors cursor-pointer rounded-lg"
              >
                <X size={16} />
              </button>
            </div>
            
            {/* Format Choice: Questions Only vs With Answer Key */}
            <div className="space-y-2">
              <label className="text-2xs font-medium text-gray-600 block">
                Answer Key Option
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: "Questions Only", value: false },
                  { label: "With Answer Key", value: true }
                ].map(({ label, value }) => (
                  <button
                    key={label}
                    onClick={() => setPrintConfig({ ...printConfig, includeAnswers: value })}
                    type="button"
                    className={`py-2.5 px-4 border text-center font-medium transition-all text-xs flex items-center justify-center gap-1.5 cursor-pointer rounded-lg ${
                      printConfig.includeAnswers === value
                        ? "bg-brand-50 border-brand-600 text-brand-600 shadow-sm"
                        : "bg-white border-gray-300 text-gray-600 hover:bg-gray-50"
                    }`}
                  >
                    <CheckCircle size={12} className={printConfig.includeAnswers === value ? "opacity-100" : "opacity-0"} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Layout Fields Grid */}
            <div className="space-y-4">
              {/* Assessment Name */}
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-600 block">Assessment Name</label>
                <input
                  type="text"
                  value={printConfig.assessmentName}
                  onChange={(e) => setPrintConfig({ ...printConfig, assessmentName: e.target.value })}
                  placeholder="e.g. Chapter 3 Biology Quiz"
                  className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                />
              </div>

              {/* School Name select dropdown */}
              <div className="space-y-1.5">
                <label className="text-2xs font-medium text-gray-600 block">School Name</label>
                <CampusSelect value={printConfig.schoolName} onChange={(schoolName) => setPrintConfig({ ...printConfig, schoolName })} extra={GROUP_NAME} />
              </div>

              {/* Subject & Lesson */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-600 block">Subject</label>
                  <input
                    type="text"
                    value={printConfig.subject}
                    onChange={(e) => setPrintConfig({ ...printConfig, subject: e.target.value })}
                    placeholder="e.g. Biology"
                    className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-2xs font-medium text-gray-600 block flex justify-between">
                    <span>Lesson</span>
                    <span className="text-2xs text-gray-500 font-normal">Optional</span>
                  </label>
                  <input
                    type="text"
                    value={printConfig.lesson}
                    onChange={(e) => setPrintConfig({ ...printConfig, lesson: e.target.value })}
                    placeholder="e.g. Cell Division"
                    className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                  />
                </div>
              </div>

              {/* Date & Day and Grade & Duration Grid */}
              <div className="grid grid-cols-2 gap-4">
                {/* Left Column: Date & Day Stack */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Date</label>
                    <input
                      type="text"
                      value={printConfig.date}
                      onChange={(e) => setPrintConfig({ ...printConfig, date: e.target.value })}
                      placeholder="e.g. 21/05/2026"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Day</label>
                    <input
                      type="text"
                      value={printConfig.day}
                      onChange={(e) => setPrintConfig({ ...printConfig, day: e.target.value })}
                      placeholder="e.g. Thursday"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                </div>

                {/* Right Column: Grade & Duration Stack */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Grade</label>
                    <input
                      type="text"
                      value={printConfig.grade}
                      onChange={(e) => setPrintConfig({ ...printConfig, grade: e.target.value })}
                      placeholder="e.g. 5th Grade"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-2xs font-medium text-gray-600 block">Duration</label>
                    <input
                      type="text"
                      value={printConfig.duration}
                      onChange={(e) => setPrintConfig({ ...printConfig, duration: e.target.value })}
                      placeholder="e.g. 30 Minutes"
                      className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Generated By (Optional) */}
              <div className="space-y-1.5 animate-in fade-in duration-200">
                <label className="text-2xs font-medium text-gray-600 block flex justify-between">
                  <span>Generated By</span>
                  <span className="text-2xs text-gray-500 font-normal">Optional</span>
                </label>
                <input
                  type="text"
                  value={printConfig.generatedBy}
                  onChange={(e) => setPrintConfig({ ...printConfig, generatedBy: e.target.value })}
                  placeholder="e.g. Mr. Rajesh Kumar"
                  className="w-full bg-white border border-gray-300 px-3.5 py-2.5 text-xs text-gray-900 outline-none focus:border-brand-600 font-medium rounded-lg"
                />
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setShowPrintConfigModal(false)}
                className="flex-1 bg-gray-100 hover:bg-gray-200 py-3 font-medium text-xs text-gray-700 hover:text-gray-900 transition-colors cursor-pointer rounded-lg"
              >
                Cancel
              </button>
              
              {activePrintMode === "pdf" && isMounted ? (
                <PDFDownloadLink
                  key={`${printConfig.assessmentName}-${printConfig.schoolName}-${printConfig.subject}-${printConfig.lesson}-${printConfig.date}-${printConfig.day}-${printConfig.grade}-${printConfig.duration}-${printConfig.generatedBy}-${printConfig.includeAnswers}-${generatedQuestions.length}`}
                  document={<QuestionBankPDFDocument questions={generatedQuestions} config={printConfig} />}
                  fileName={`${printConfig.assessmentName.replace(/\s+/g, "_") || "Assessment"}_${printConfig.includeAnswers ? "Solutions" : "Questions"}.pdf`}
                  onClick={() => {
                    setTimeout(() => setShowPrintConfigModal(false), 500);
                  }}
                  className="flex-1 bg-brand-600 hover:bg-brand-700 py-3 font-medium text-xs flex items-center justify-center gap-1.5 transition-all text-white no-underline text-center cursor-pointer shadow-md rounded-xl"
                >
                  {({ loading, error }) => (
                    loading ? (
                      <>
                        <Spinner size={13} />
                        Generating...
                      </>
                    ) : error ? (
                      "Error creating PDF"
                    ) : (
                      <>
                        <FileDown size={13} />
                        Download PDF
                      </>
                    )
                  )}
                </PDFDownloadLink>
              ) : (
                <button
                  onClick={handlePrint}
                  type="button"
                  className="flex-1 py-3 font-medium text-xs flex items-center justify-center gap-1.5 transition-all text-white bg-brand-600 hover:bg-brand-700 shadow-md cursor-pointer rounded-lg"
                >
                  <Printer size={13} />
                  Print Exam
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
