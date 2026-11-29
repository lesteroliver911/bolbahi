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
        <div className="mb-2 flex min-h-9 items-center justify-between gap-3">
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

/** Pill tabs that stay under the page header. */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; hi: string; en: string }[]; value: T; onChange: (v: T) => void }) {
  const { t } = useLang();
  return (
    <div className="no-print sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto max-w-md px-4 py-2">
        <div role="tablist" className="grid gap-1 rounded-full border border-line bg-surface p-1" style={{ gridTemplateColumns: `repeat(${tabs.length}, 1fr)` }}>
          {tabs.map((x) => (
            <button key={x.id} role="tab" aria-selected={value === x.id} onClick={() => { onChange(x.id); window.scrollTo({ top: 0 }); }}
              className={`h-9 rounded-full text-sm font-medium transition-colors ${value === x.id ? "bg-primary text-white" : "text-muted"}`}>
              {t(x.hi, x.en)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The BolBahi mark: a bahi's cover and stitched spine, with a voice wave turning into ledger lines. */
export function LogoMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <rect width="64" height="64" rx="15" fill="#7a1f2b" />
      <path d="M14 11v42" stroke="#e8a317" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="3.2 4.4" />
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M23 27.5v9" /><path d="M29.5 21v22" /><path d="M36 26v12" />
        <path d="M42.5 25h10" /><path d="M42.5 32h7" /><path d="M42.5 39h10" />
      </g>
    </svg>
  );
}

/** Mark plus the name in both scripts. */
export function Logo() {
  return (
    <span className="flex items-center gap-2" aria-label="BolBahi, बोल बही">
      <LogoMark size={30} />
      <span className="leading-none">
        <span className="block text-base font-bold tracking-tight text-ink">BolBahi</span>
        <span className="block text-xs font-medium text-bahi">बोल बही</span>
      </span>
    </span>
  );
}
