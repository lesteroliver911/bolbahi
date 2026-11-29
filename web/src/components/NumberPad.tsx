"use client";
import { Delete } from "lucide-react";
import { inr } from "@/lib/format";

/** Number pad for Tap mode. Value is a digit string. */
export function NumberPad({ value, onChange, quick = [100, 250, 500] }: { value: string; onChange: (v: string) => void; quick?: number[] }) {
  const press = (d: string) => onChange((value + d).replace(/^0+/, "").slice(0, 7));
  const key = "h-14 rounded-control border border-line bg-surface text-xl font-semibold shadow-card active:bg-primary-soft";
  return (
    <div>
      <div className="num mb-3 rounded-card border-2 border-primary bg-surface px-4 py-3 text-right text-2xl font-bold" aria-live="polite">
        {inr(Number(value || 0))}
      </div>
      <div className="mb-3 flex gap-2">
        {quick.map((q) => (
          <button key={q} onClick={() => onChange(String(q))} className="h-11 flex-1 rounded-full border border-primary bg-primary-soft text-base font-semibold text-primary">
            <span className="num">{inr(q)}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} className={key} onClick={() => press(d)}>{d}</button>
        ))}
        <button className={key} onClick={() => press("00")}>00</button>
        <button className={key} onClick={() => press("0")}>0</button>
        <button className={key} aria-label="Delete" onClick={() => onChange(value.slice(0, -1))}>
          <Delete className="mx-auto" />
        </button>
      </div>
    </div>
  );
}
