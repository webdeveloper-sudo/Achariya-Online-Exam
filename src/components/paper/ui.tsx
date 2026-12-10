"use client";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

// Small styled primitives matching the portal's look (colours and corners come from globals.css).

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Label({ children }: { children: ReactNode }) {
  return <label className="block text-2xs font-medium text-gray-500 mb-1">{children}</label>;
}

const field = "w-full bg-white border border-gray-300 px-3 py-2 text-xs text-gray-900 outline-none focus:border-brand-600 rounded-lg";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(field, "font-semibold", props.className)} />;
}

export function TextArea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cx(field, "leading-relaxed", props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(field, "font-semibold", props.className)} />;
}

type BtnVariant = "primary" | "secondary" | "danger" | "ghost" | "success";
const variants: Record<BtnVariant, string> = {
  primary: "bg-brand-600 text-white hover:bg-brand-700 border border-brand-600",
  secondary: "bg-white text-gray-800 border border-gray-300 hover:border-brand-600 hover:text-brand-600",
  danger: "bg-white text-red-600 border border-red-200 hover:bg-red-50",
  ghost: "bg-transparent text-gray-600 hover:text-brand-600 border border-transparent",
  success: "bg-emerald-600 text-white hover:bg-emerald-700 border border-emerald-600",
};

export function Btn({ variant = "secondary", className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        "inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer rounded-lg",
        variants[variant],
        className,
      )}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("bg-white border border-gray-200 shadow-sm rounded-xl", className)}>{children}</div>;
}

export function Badge({ children, tone = "gray" }: { children: ReactNode; tone?: "gray" | "blue" | "amber" | "red" | "green" }) {
  const tones = {
    gray: "bg-gray-100 text-gray-600",
    blue: "bg-brand-50 text-brand-600",
    amber: "bg-amber-50 text-amber-700 border border-amber-200",
    red: "bg-red-50 text-red-600",
    green: "bg-emerald-50 text-emerald-700",
  };
  return <span className={cx("inline-flex items-center gap-1 px-2 py-0.5 text-2xs font-medium rounded-sm whitespace-nowrap", tones[tone])}>{children}</span>;
}

/**
 * In-page confirmation. Use this instead of window.confirm() during a live
 * test: the browser dialog blurs the window, which counts as a tab switch.
 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Continue",
  cancelLabel = "Go back",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[300] bg-gray-950/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="max-w-md w-full bg-white border border-gray-200 shadow-lg p-6 space-y-4 rounded-xl">
        <h3 className="text-lg font-semibold text-brand-800">{title}</h3>
        {message && <div className="text-sm text-gray-600 leading-relaxed">{message}</div>}
        <div className="flex justify-end gap-2 pt-1">
          <Btn onClick={onCancel} className="!px-4 !py-2.5">
            {cancelLabel}
          </Btn>
          <Btn variant="primary" onClick={onConfirm} className="!px-4 !py-2.5" autoFocus>
            {confirmLabel}
          </Btn>
        </div>
      </div>
    </div>
  );
}
