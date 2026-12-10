"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useRouter, usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import { STAFF_LOGIN, clearSession } from "@/lib/staff-client";
import { Menu } from "lucide-react";

export default function RecruiterLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [recruiter, setRecruiter] = useState<any>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  useEffect(() => {
    const savedToken = localStorage.getItem("recruiterToken");
    const savedUser = localStorage.getItem("recruiterUser");
    if (!savedToken || !savedUser) {
      router.push("/admin");
      return;
    }
    setRecruiter(JSON.parse(savedUser));
  }, [pathname, router]);

  const handleLogout = () => {
    clearSession();
    router.push(STAFF_LOGIN);
  };

  // Derive active tab for standard recruiter sidebar
  let activeTab = "dashboard";
  if (pathname.includes("/recruitment/paper-builder")) {
    activeTab = "paper_builder";
  } else if (pathname.includes("/recruitment/generate")) {
    activeTab = "generator";
  } else if (pathname.includes("/recruitment/candidates")) {
    activeTab = "candidates";
  } else if (pathname.includes("/recruitment/sessions")) {
    activeTab = "sessions";
  } else if (pathname.includes("/recruitment/assessments")) {
    activeTab = "assessments";
  }

  const handleTabChange = (tab: string) => {
    if (tab === "dashboard") {
      router.push("/recruitment/dashboard");
    } else if (tab === "paper_builder") {
      router.push("/recruitment/paper-builder");
    } else if (tab === "generator") {
      router.push("/recruitment/generate");
    } else if (tab === "candidates") {
      router.push("/recruitment/candidates");
    } else if (tab === "sessions") {
      router.push("/recruitment/sessions");
    } else if (tab === "assessments") {
      router.push("/recruitment/assessments");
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
        role="recruiter"
        activeTab={activeTab}
        setActiveTab={(tab) => {
          handleTabChange(tab);
          setIsSidebarOpen(false);
        }}
        userName={recruiter?.name || "Recruiter"}
        userEmail={recruiter?.email || "recruitment@achariya.org"}
        onLogout={handleLogout}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Page content */}
      <div className="flex-1 min-w-0 py-8 h-screen overflow-y-auto relative z-10">
        <div className="container mx-auto">{children}</div>
      </div>
    </div>
  );
}

