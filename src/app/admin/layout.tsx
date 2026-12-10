"use client";

import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (pathname === "/admin") return; // the sign-in page itself
    const t = localStorage.getItem("adminToken");
    const u = localStorage.getItem("adminUser");
    if (!t || !u) {
      router.push("/admin");
    }
  }, [pathname, router]);

  if (pathname === "/admin") return <>{children}</>;

  return (
    <>
      {/* The page itself scrolls, so there is one scrollbar */}
      <div className="min-h-screen relative z-10 text-gray-900">{children}</div>
     {/* Footer */}
      <footer className="bg-brand-950 py-6 border-t border-white/5 text-center text-xs text-gray-300">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>© 2026 Achariya Educational Group. Administrative Hub.</p>
          <div className="flex items-center gap-4">
            <span className="h-2 w-2 bg-emerald-500 rounded-full animate-pulse" />
            <span className="text-gray-300">All Master Systems Active</span>
          </div>
        </div>
      </footer>
    </>
  );
}
