"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useRouter, usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { STAFF_LOGIN, clearSession } from "@/lib/staff-client";
import { Menu } from "lucide-react";

export default function DirectorLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [director, setDirector] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem("directorToken");
    const savedUser = localStorage.getItem("directorUser");
    if (!savedToken || !savedUser) {
      router.push("/admin");
      return;
    }
    setDirector(JSON.parse(savedUser));
  }, [pathname, router]);

  const handleLogout = () => {
    clearSession();
    router.push(STAFF_LOGIN);
  };

  // Derive active tab for director sidebar
  let activeTab = "dashboard";
  if (pathname.includes("/director/paper-builder")) {
    activeTab = "paper_builder";
  } else if (pathname.includes("/director/generate")) {
    activeTab = "generator";
  } else if (pathname.includes("/director/admins/new")) {
    activeTab = "add_admin";
  } else if (pathname.includes("/director/admins") || pathname.includes("/director/teachers")) {
    activeTab = "admins";
  } else if (pathname.includes("/director/campuses")) {
    activeTab = "campuses";
  } else if (pathname.includes("/director/settings")) {
    activeTab = "settings";
  } else if (pathname.includes("/director/sessions")) {
    activeTab = "sessions";
  } else if (pathname.includes("/director/assessments")) {
    activeTab = "assessments";
  }

  const handleTabChange = (tab: string) => {
    if (tab === "dashboard") {
      router.push("/director/dashboard");
    } else if (tab === "paper_builder") {
      router.push("/director/paper-builder");
    } else if (tab === "generator") {
      router.push("/director/generate");
    } else if (tab === "admins") {
      router.push("/director/admins");
    } else if (tab === "add_admin") {
      router.push("/director/admins/new");
    } else if (tab === "campuses") {
      router.push("/director/campuses");
    } else if (tab === "settings") {
      router.push("/director/settings");
    } else if (tab === "sessions") {
      router.push("/director/sessions");
    } else if (tab === "assessments") {
      router.push("/director/assessments");
    }
  };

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
        role="director"
        activeTab={activeTab}
        setActiveTab={(tab) => {
          handleTabChange(tab);
          setIsSidebarOpen(false);
        }}
        userName={director?.name || "Director"}
        userEmail={director?.email || "director.la@achariya.org"}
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
