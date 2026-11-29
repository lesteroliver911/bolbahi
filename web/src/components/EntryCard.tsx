"use client";
import { Volume2 } from "lucide-react";
import { inr } from "@/lib/format";
import { useLang } from "@/lib/lang";
import type { Entry, EntryType, Member } from "@/lib/engine/types";
import { TYPE_HI, TYPE_ORDER } from "@/lib/engine/types";

const EN: Record<EntryType, string> = { savings: "Savings", repayment: "Instalment", interest: "Interest", fine: "Fine", loan_disbursed: "New loan" };

/** One member's lines for this meeting: name, then each amount as a chip she can tap to change. */
export function EntryCard({
  member, entries, fresh, onPlay, onEdit,
}: {
  member: Member; entries: Entry[]; fresh?: boolean; onPlay: () => void; onEdit: (e: Entry) => void;
}) {
  const { t } = useLang();
  const byType = TYPE_ORDER.map((ty) => [ty, entries.filter((e) => e.type === ty)] as const).filter(([, es]) => es.length);
  return (
    <section key={fresh ? entries.length : undefined}
      className={`mb-2 rounded-card border bg-surface px-4 py-3 shadow-card ${fresh ? "ink-in border-primary/50 ring-2 ring-primary/10" : "border-line"}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="min-w-0 truncate font-semibold">{t(member.name_hi, member.name_en)}</p>
        <span className="flex shrink-0 items-center gap-1">
          {member.loan_outstanding > 0 && (
            <span className="text-xs text-muted">{t("बाकी लोन", "Loan left")} <b className="num text-ink">{inr(member.loan_outstanding)}</b></span>
          )}
          <button onClick={onPlay} aria-label={t("सुनें", "Play")} className="-mr-2 grid h-9 w-9 place-items-center rounded-full text-primary hover:bg-primary-soft"><Volume2 size={18} /></button>
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {byType.map(([ty, es]) => (
          <button key={ty} onClick={() => onEdit(es[es.length - 1])} aria-label={t("बदलें", "Edit")}
            className={`flex h-8 items-center gap-1.5 rounded-full px-3 text-sm ${ty === "loan_disbursed" ? "bg-bahi-soft text-bahi" : "bg-bg"}`}>
            <span className="text-muted">{t(TYPE_HI[ty as EntryType], EN[ty as EntryType])}</span>
            <span className="num font-bold text-ink">{inr(es.reduce((a, e) => a + e.amount, 0))}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
