"use client";
// One language on screen at a time: हिंदी (default, for the bookkeeper) or English.
import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

export type Lang = "hi" | "en";
const KEY = "bolbahi-lang";
const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: "hi", setLang: () => {} });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setL] = useState<Lang>("hi");
  useEffect(() => {
    try { const v = localStorage.getItem(KEY); if (v === "hi" || v === "en") setL(v); } catch { /* storage unavailable */ }
  }, []);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = (l: Lang) => {
    setL(l);
    try { localStorage.setItem(KEY, l); } catch { /* storage unavailable */ }
  };
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>;
}

export function useLang() {
  const { lang, setLang } = useContext(Ctx);
  const t = <T,>(hi: T, en: T): T => (lang === "hi" ? hi : en);
  return { lang, setLang, t };
}

/** Two-option switch for the app bars. */
export function LangSwitch() {
  const { lang, setLang } = useLang();
  const opt = (l: Lang, label: string, name: string) => (
    <button
      onClick={() => setLang(l)}
      aria-pressed={lang === l}
      aria-label={name}
      title={name}
      className={`grid h-9 min-w-10 place-items-center rounded-full px-2.5 text-sm font-semibold ${lang === l ? "bg-bahi text-white" : "text-muted"}`}
    >
      {label}
    </button>
  );
  return (
    <div role="group" aria-label="भाषा, Language" className="no-print flex shrink-0 rounded-full border border-line bg-surface p-0.5">
      {opt("hi", "अ", "हिंदी")}
      {opt("en", "En", "English")}
    </div>
  );
}
