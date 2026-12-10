"use client";
import Link from "next/link";
import Logo from "@/components/Logo";
import { ADMIN_PAGES } from "@/lib/admin-pages";
import { useStaff } from "@/lib/staff-client";
import {
  ArrowLeft,
  UserPlus,
  LayoutDashboard,
  Users,
  Brain,
  ClipboardCheck,
  LogOut,
  ShieldCheck,
  Activity,
  History,
  FileStack,
  School,
  GraduationCap,
  Settings
} from "lucide-react";

interface SidebarProps {
  role: "admin" | "teacher" | "recruiter" | "director";
  activeTab: string;
  setActiveTab: (tab: string) => void;
  userName: string;
  userEmail: string;
  onLogout: () => void;
  isOpen?: boolean;
  onClose?: () => void;
}

export default function Sidebar({
  role,
  activeTab,
  setActiveTab,
  userName,
  userEmail,
  onLogout,
  isOpen = false,
  onClose
}: SidebarProps) {
  // Admin pages this person can open, as set by the director.
  const staff = useStaff(role);
  const granted = staff?.pages ?? [];
  const adminMenuItems = [
    { id: "teachers", label: "Educators Registry", icon: Users },
    { id: "assessments", label: "All Assessments", icon: ClipboardCheck },
    { id: "live_sessions", label: "Conducted Sessions", icon: Activity }
  ];

  const recruiterAdminMenuItems = [
    { id: "recruiter_candidates", label: "Candidate Registry", icon: Users },
    { id: "recruiter_sessions", label: "Recruiter Conducted Sessions", icon: Activity },
    { id: "recruiter_assessments", label: "Recruiters Assessments", icon: ClipboardCheck }
  ];

  const teacherMenuItems = [
    { id: "dashboard", label: "Console Overview", icon: LayoutDashboard },
    { id: "generator", label: "AI Generator", icon: Brain },
    { id: "paper_builder", label: "Paper Builder", icon: FileStack },
    { id: "assessments", label: "My Assessments", icon: ClipboardCheck },
    { id: "students", label: "Students Registry", icon: GraduationCap },
    { id: "live_sessions", label: "Conducted Sessions", icon: Activity }
  ];

  const recruiterMenuItems = [
    { id: "generator", label: "AI Generator", icon: Brain },
    { id: "paper_builder", label: "Paper Builder", icon: FileStack },
    { id: "dashboard", label: "Console Overview", icon: LayoutDashboard },
    { id: "candidates", label: "Candidate Registry", icon: Users },
    { id: "sessions", label: "Sessions Conducted", icon: History },
    { id: "assessments", label: "Assessments", icon: ClipboardCheck }
  ];

  const directorMenuItems = [
    { id: "generator", label: "AI Generator", icon: Brain },
    { id: "paper_builder", label: "Paper Builder", icon: FileStack },
    { id: "dashboard", label: "Console Overview", icon: LayoutDashboard },
    { id: "admins", label: "Admins Management", icon: Users },
    { id: "add_admin", label: "Add Admin", icon: UserPlus },
    { id: "campuses", label: "Campus Management", icon: School },
    { id: "sessions", label: "Sessions Conducted", icon: History },
    { id: "assessments", label: "Assessments", icon: ClipboardCheck },
    { id: "settings", label: "Settings", icon: Settings }
  ];

  let menuItems = adminMenuItems;
  if (role === "teacher") {
    menuItems = teacherMenuItems;
  } else if (role === "recruiter") {
    menuItems = recruiterMenuItems;
  } else if (role === "director") {
    menuItems = directorMenuItems;
  }

  let roleLabel = "Admin Gateway";
  if (role === "teacher") {
    roleLabel = staff?.role === "Principal" ? "Principal Hub" : "Educator Hub";
  } else if (role === "recruiter") {
    roleLabel = "Recruiter Console";
  } else if (role === "director") {
    roleLabel = "Director Console";
  }

  return (
    <>
      {/* Mobile Sidebar backdrop overlay */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 bg-gray-950/45 z-45 md:hidden animate-in fade-in duration-200"
        />
      )}

      <aside
        className={`w-72 bg-brand-900 text-brand-100 flex flex-col justify-between h-screen shrink-0 select-none transition-transform duration-300 ease-in-out z-50 fixed inset-y-0 left-0 md:sticky md:top-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        {/* Upper Brand Section */}
        <div className="p-6 space-y-6 overflow-y-auto flex-1 min-h-0 [--scroll-thumb:var(--color-brand-700)] [--scroll-thumb-hover:var(--color-brand-500)]">
          <div className="flex items-center gap-3">
            <Logo size={56} />
            <div>
              <h1 className="text-lg font-semibold text-white leading-tight">Achariya</h1>
              <p className="text-xs text-brand-300 mt-0.5">
                {roleLabel}
              </p>
            </div>
          </div>

          {/* Security Badge */}
          <div className="flex items-center gap-2 text-xs text-brand-200">
            <ShieldCheck size={14} className="text-brand-300 shrink-0" />
            <span className="truncate">Secure SSL Terminal Active</span>
          </div>

          {/* Menu Navigation */}
          <nav className="space-y-6 pt-2">
            {role === "admin" ? (
              <>
                {staff && staff.role !== "Admin" && (
                  <Link href={staff.role === "Director" ? "/director/dashboard" : "/teacher/dashboard"} className="flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-white hover:bg-white/6">
                    <ArrowLeft size={16} /> Back to my workspace
                  </Link>
                )}
                <div className={granted.some((p) => adminMenuItems.some((m) => m.id === p)) ? "space-y-1" : "hidden"}>
                  <p className="text-xs text-brand-300 px-3 mb-2">Teacher Activities</p>
                  {adminMenuItems.filter((item) => granted.some((p) => p === item.id)).map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id || 
                                     (item.id === "teachers" && ["list", "create", "upload"].includes(activeTab)) ||
                                     (item.id === "live_sessions" && activeTab === "view_live_session") ||
                                     (item.id === "assessments" && activeTab === "view_assessment");
                    
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          if (onClose) onClose();
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left ${
                          isActive
                            ? "bg-white/12 text-white font-medium"
                            : "text-brand-100 hover:text-white hover:bg-white/6"
                        }`}
                      >
                        <Icon size={16} className={isActive ? "text-white shrink-0" : "text-brand-300 shrink-0"} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className={granted.some((p) => recruiterAdminMenuItems.some((m) => m.id === p)) ? "space-y-1" : "hidden"}>
                  <p className="text-xs text-brand-300 px-3 mb-2">Recruiter Activities</p>
                  {recruiterAdminMenuItems.filter((item) => granted.some((p) => p === item.id)).map((item) => {
                    const Icon = item.icon;
                    const isActive = activeTab === item.id || 
                                     (item.id === "recruiter_candidates" && activeTab === "view_recruiter_candidate") ||
                                     (item.id === "recruiter_sessions" && activeTab === "view_recruiter_session") ||
                                     (item.id === "recruiter_assessments" && activeTab === "view_recruiter_assessment");
                    
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveTab(item.id);
                          if (onClose) onClose();
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left ${
                          isActive
                            ? "bg-white/12 text-white font-medium"
                            : "text-brand-100 hover:text-white hover:bg-white/6"
                        }`}
                      >
                        <Icon size={16} className={isActive ? "text-white shrink-0" : "text-brand-300 shrink-0"} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <div className="space-y-1">
                {menuItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id || 
                                   (item.id === "teachers" && (["list", "create", "upload"].includes(activeTab) || activeTab === "teacher_detail")) ||
                                   (item.id === "live_sessions" && activeTab === "view_live_session") ||
                                   (item.id === "candidates" && activeTab === "candidate_detail") ||
                                   (item.id === "assessments" && activeTab === "view_assessment");
                  
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        if (onClose) onClose();
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm text-left ${
                        isActive
                          ? "bg-white/12 text-white font-medium"
                          : "text-brand-100 hover:text-white hover:bg-white/6"
                      }`}
                    >
                      <Icon size={16} className={isActive ? "text-white shrink-0" : "text-brand-300 shrink-0"} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            )}
            {role !== "admin" && granted.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs text-brand-300 px-3 mb-2">Admin Pages</p>
                {ADMIN_PAGES.filter((p) => granted.includes(p.id)).map((p) => (
                  <Link key={p.id} href={`/admin/dashboard?tab=${p.id}`} className="flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-brand-100 hover:text-white hover:bg-white/6">
                    <ShieldCheck size={16} className="text-brand-300 shrink-0" />
                    <span>{p.label}</span>
                  </Link>
                ))}
              </div>
            )}
          </nav>
        </div>

        {/* User profile footer card */}
        <div className="p-4 border-t border-white/10 space-y-3 shrink-0">
          <div className="flex items-center gap-3">
            {/* Flat Avatar */}
            <div className="h-9 w-9 bg-brand-700 text-white flex items-center justify-center font-medium text-sm uppercase rounded-full">
              {userName ? userName.slice(0, 2) : "AC"}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-white truncate">{userName || "Educator"}</p>
              <p className="text-xs text-brand-300 truncate">{userEmail || "no-reply@achariya.org"}</p>
            </div>
          </div>

          {/* Logout button */}
          <button
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 border border-white/15 text-brand-100 hover:bg-white/10 hover:text-white text-sm"
          >
            <LogOut size={13} />
            <span>Exit Session</span>
          </button>
        </div>
      </aside>
    </>
  );
}
