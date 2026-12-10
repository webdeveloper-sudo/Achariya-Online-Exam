"use client";

import { useEffect, useState } from "react";
import Logo from "@/components/Logo";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { Spinner } from "@/components/Loader";
import { anyToken, clearSession, fetchMe, saveSession } from "@/lib/staff-client";

/** The single sign-in page for all staff. The role comes from the email. */
export default function StaffLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; activate?: boolean } | null>(null);

  // Already signed in: go straight to your own start page.
  useEffect(() => {
    const token = anyToken();
    if (!token) return;
    fetchMe(token)
      .then(({ status, user }) => {
        if (user) {
          saveSession(token, user);
          router.replace(user.home);
        } else if (status === 401) clearSession();
      })
      .catch(() => {});
  }, [router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ text: data.message || "Could not sign you in.", activate: data.code === "ACCOUNT_NOT_ACTIVATED" });
        setLoading(false);
        return;
      }
      saveSession(data.token, data.user);
      router.push(data.user.home);
    } catch {
      setError({ text: "Could not reach the server. Check your connection and try again." });
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen text-gray-900 flex flex-col items-center justify-center p-4 bg-transparent">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Logo size={128} alt="Achariya" className="mx-auto mb-4" />
          <h1 className="text-3xl font-semibold">Staff Sign In</h1>
          <p className="text-sm text-gray-600 mt-2">For directors, admins, principals and teachers.</p>
        </div>

        <div className="bg-white border border-gray-200 p-8 shadow-lg space-y-6 rounded-xl">
          {error && (
            <div role="alert" className="p-4 bg-red-50 border border-red-200 flex items-start gap-3 text-red-600 text-sm rounded-lg">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <span>
                {error.text}{" "}
                {error.activate && (
                  <Link href="/teacher/activate" className="font-medium underline">
                    Activate now
                  </Link>
                )}
              </span>
            </div>
          )}

          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="email" className="text-xs font-medium text-gray-700">Email address</label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                <input id="email" type="email" required autoFocus autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field pl-12 pr-4 py-3 bg-white text-gray-900 placeholder-gray-400" placeholder="you@achariya.org" />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="password" className="text-xs font-medium text-gray-700">Password</label>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-500" size={18} />
                <input id="password" type={show ? "text" : "password"} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className="input-field pl-12 pr-12 py-3 bg-white text-gray-900 placeholder-gray-400" placeholder="••••••••" />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-500 hover:text-gray-900 cursor-pointer">
                  {show ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button type="submit" disabled={loading} className="w-full bg-brand-600 hover:bg-brand-800 text-white font-medium py-3.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2 text-sm cursor-pointer">
              {loading && <Spinner size={16} />}
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="pt-5 border-t border-gray-200 text-center text-xs text-gray-600">
            First time here?{" "}
            <Link href="/teacher/activate" className="font-medium text-brand-600 hover:underline">
              Activate your account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
