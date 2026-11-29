"use client";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";
import { LangSwitch, useLang } from "@/lib/lang";

/** Shows the Hindi or the English text, whichever language is on. */
export function Bi({ hi, en, size = "md", className = "" }: { hi: ReactNode; en: ReactNode; size?: "sm" | "md" | "lg"; className?: string }) {
  const { t } = useLang();
  const cls = size === "lg" ? "text-xl font-semibold" : size === "sm" ? "text-sm font-medium" : "text-base";
  return <span className={`block ${cls} ${className}`}>{t(hi, en)}</span>;
}

/** White app bar with a thin maroon band, the page title and the language switch. */
export function Cover({ kicker, title, sub, back, right }: { kicker?: ReactNode; title: ReactNode; sub?: ReactNode; back?: string; right?: ReactNode }) {
  const { t } = useLang();
  return (
    <header className="cover px-4 pb-4 pt-3">
      <div className="mx-auto max-w-md">
        <div className="mb-1 flex min-h-9 items-center justify-between gap-3">
          {back ? (
            <Link href={back} className="-ml-2 inline-flex h-10 items-center gap-1 rounded-control px-2 text-sm font-medium text-primary">
              <ArrowLeft size={18} /> {t("होम", "Home")}
            </Link>
          ) : <span className="text-sm font-semibold text-bahi">{kicker}</span>}
          <LangSwitch />
        </div>
        {back && kicker && <p className="text-sm text-muted">{kicker}</p>}
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-xl leading-snug">{title}</h1>
          {right}
        </div>
        {sub && <p className="mt-0.5 text-sm text-muted">{sub}</p>}
      </div>
    </header>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-card border border-line bg-surface shadow-card ${className}`}>{children}</section>;
}

type Variant = "primary" | "secondary" | "ghost" | "danger";
const VARIANT: Record<Variant, string> = {
  primary: "bg-primary text-white",
  secondary: "border border-line bg-surface text-ink",
  ghost: "text-primary",
  danger: "border border-danger bg-danger-soft text-danger",
};

/** Class string for buttons and for links that look like buttons. */
export const buttonClass = (variant: Variant = "primary", className = "") =>
  `inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 text-base font-semibold disabled:opacity-40 ${VARIANT[variant]} ${className}`;

export function Button({ variant = "primary", className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button {...rest} className={buttonClass(variant, className)} />;
}

/** Bottom sheet. Pass `title` for a heading row (with a close button when `onClose` is given). */
export function Sheet({ children, onClose, label, title }: { children: ReactNode; onClose?: () => void; label: string; title?: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="no-print fixed inset-0 z-40 flex items-end justify-center bg-ink/50" role="dialog" aria-label={label} onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-2xl bg-bg p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-line" />
        {title && (
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 className="text-xl leading-snug">{title}</h2>
            {onClose && (
              <button onClick={onClose} aria-label={t("बंद", "Close")} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface"><X size={20} /></button>
            )}
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

/** Button label in the current language, with an optional smaller second line. */
export function Label({ hi, en, subHi, subEn, light = false }: { hi: string; en: string; subHi?: string; subEn?: string; light?: boolean }) {
  const { t } = useLang();
  const sub = t(subHi, subEn);
  return (
    <span className="text-left">
      <span className="block text-base font-semibold leading-snug">{t(hi, en)}</span>
      {sub && <span className={`block text-sm font-normal ${light ? "text-white/85" : "text-muted"}`}>{sub}</span>}
    </span>
  );
}

export const Page = ({ children, wide = false }: { children: ReactNode; wide?: boolean }) => (
  <main className={`mx-auto w-full ${wide ? "max-w-4xl" : "max-w-md"} px-4 pb-10 pt-4`}>{children}</main>
);
