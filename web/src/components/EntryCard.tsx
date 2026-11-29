"use client";
import { Pencil, Volume2 } from "lucide-react";
import { inr } from "@/lib/format";
import { useLang } from "@/lib/lang";
import type { Entry, EntryType, Member } from "@/lib/engine/types";
import { TYPE_HI, TYPE_ORDER } from "@/lib/engine/types";

const EN: Record<EntryType, string> = { savings: "Savings", repayment: "Instalment", interest: "Interest", fine: "Fine", loan_disbursed: "New loan" };

/** One member's lines for this meeting, written like a ledger row. */
export function EntryCard({
  member, entries, fresh, onPlay, onEdit,
}: {
  member: Member; entries: Entry[]; fresh?: boolean; onPlay: () => void; onEdit: (e: Entry) => void;
}) {
  const { t } = useLang();
  const byType = TYPE_ORDER.map((ty) => [ty, entries.filter((e) => e.type === ty)] as const).filter(([, es]) => es.length);
  return (
    <section key={fresh ? entries.length : undefined} className={`mb-3 overflow-hidden rounded-card border bg-surface shadow-card ${fresh ? "ink-in border-primary" : "border-line"}`}>
      <div className="flex items-center justify-between gap-2 px-4 pt-2">
        <p className="min-w-0 text-lg font-semibold leading-snug">{t(member.name_hi, member.name_en)}</p>
        <div className="flex gap-1">
          <button onClick={onPlay} aria-label={t("सुनें", "Play")} className="grid h-11 w-11 place-items-center rounded-full text-primary hover:bg-primary-soft"><Volume2 size={20} /></button>
          <button onClick={() => onEdit(entries[entries.length - 1])} aria-label={t("बदलें", "Edit")} className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-bg"><Pencil size={18} /></button>
        </div>
      </div>
      <div className="px-4 pb-1">
        {byType.map(([ty, es]) => (
          <button key={ty} onClick={() => onEdit(es[es.length - 1])} className="flex h-10 w-full items-center justify-between border-t border-line text-left first:border-t-0">
            <span className="text-base">{t(TYPE_HI[ty as EntryType], EN[ty as EntryType])}</span>
            <span className="num text-lg font-bold">{inr(es.reduce((a, e) => a + e.amount, 0))}</span>
          </button>
        ))}
      </div>
      {member.loan_outstanding > 0 && (
        <p className="border-t border-line bg-bg px-4 py-2 text-sm text-muted">
          {t("बाकी लोन", "Loan left")} <b className="num text-ink">{inr(member.loan_outstanding)}</b>
        </p>
      )}
    </section>
  );
}
