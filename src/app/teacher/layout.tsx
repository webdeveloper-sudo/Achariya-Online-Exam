"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useRouter, usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { STAFF_LOGIN, clearSession } from "@/lib/staff-client";
import { Menu } from "lucide-react";

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [teacher, setTeacher] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/teacher/activate") return; // open to people who have no account yet
    const savedToken = localStorage.getItem("teacherToken");
    const savedUser = localStorage.getItem("teacherUser");
    if (!savedToken || !savedUser) {
      router.push("/admin");
      return;
    }
    setTeacher(JSON.parse(savedUser));
  }, [pathname, router]);

  const handleLogout = () => {
    clearSession();
    router.push(STAFF_LOGIN);
  };

  // Derive active tab for standard sidebar
  let activeTab = "dashboard";
  if (pathname.includes("/teacher/paper-builder")) {
    activeTab = "paper_builder";
  } else if (pathname.includes("/teacher/generate")) {
    activeTab = "generator";
  } else if (pathname.includes("/teacher/students")) {
    activeTab = "students";
  } else if (pathname.includes("/teacher/assessments")) {
    activeTab = "assessments";
  } else if (pathname.includes("/teacher/live-sessions")) {
    activeTab = "live_sessions";
  }

  const handleTabChange = (tab: string) => {
    if (tab === "dashboard") {
      router.push("/teacher/dashboard");
    } else if (tab === "paper_builder") {
      router.push("/teacher/paper-builder");
    } else if (tab === "generator") {
      router.push("/teacher/generate");
    } else if (tab === "students") {
      router.push("/teacher/students");
    } else if (tab === "assessments") {
      router.push("/teacher/assessments");
    } else if (tab === "live_sessions") {
      router.push("/teacher/live-sessions");
    }
  };

  // Don't show sidebar on login/activate pages
  const noSidebarRoutes = ["/teacher/activate"];
  if (noSidebarRoutes.includes(pathname)) return <>{children}</>;

  return (
    <div className="min-h-screen flex flex-col md:flex-row relative overflow-hidden text-gray-900" data-portal-layout="true">

      {/* Mobile Top Header */}
      <div className="flex md:hidden items-center justify-between px-5 py-3 bg-brand-900 relative z-20 w-full shrink-0">
        <div className="flex items-center gap-3">
          <Logo size={44} />
          <span className="text-base font-semibold text-white">Achariya</span>
        </div>
        <button 
          onClick={() => setIsSidebarOpen(true)}
          className="p-2 text-white hover:bg-white/10"
        >
          <Menu size={20} />
        </button>
      </div>

      {/* Shared Global Sidebar */}
      <Sidebar
        role="teacher"
        activeTab={activeTab}
        setActiveTab={(tab) => {
          handleTabChange(tab);
          setIsSidebarOpen(false);
        }}
        userName={teacher?.name || teacher?.userName || "Educator"}
        userEmail={teacher?.email || "no-reply@achariya.org"}
        onLogout={handleLogout}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Page content */}
      <div className="flex-1 min-w-0 h-screen py-8 overflow-y-auto relative z-10">
        {children}
      </div>
    </div>
  );
}
