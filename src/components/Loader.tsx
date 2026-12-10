import React from "react";

/** The one loading mark used everywhere: pages, cards, buttons and toasts. */
export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={`animate-spinner shrink-0 ${className}`}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.5" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

interface LoaderProps {
  message?: string;
  variant?: "fullPage" | "inline" | "card";
  className?: string;
}

const layouts = {
  fullPage: "fixed inset-0 z-[9999] flex-col gap-4 bg-gray-100",
  card: "min-h-[200px] flex-col gap-4 p-12",
  inline: "gap-2.5 p-4",
};

export default function Loader({ message = "Loading details...", variant = "inline", className = "" }: LoaderProps) {
  return (
    <div className={`flex items-center justify-center text-sm text-gray-600 ${layouts[variant]} ${className}`} role="status" aria-label={message}>
      <Spinner size={variant === "inline" ? 18 : 32} className="text-brand-600" />
      <span>{message}</span>
    </div>
  );
}
