"use client";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { Download, Home, MessageCircle, Printer, Volume2 } from "lucide-react";
import { buttonClass, Cover, Page } from "@/components/ui";
import { api } from "@/lib/api";
import type { CloseResult, EntryType, Group, MemberSummary } from "@/lib/engine/types";
import { TYPE_HI } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { useLang } from "@/lib/lang";
import { speak } from "@/lib/voice";

const EN: Record<EntryType, string> = { savings: "savings", repayment: "instalment", interest: "interest", fine: "fine", loan_disbursed: "new loan" };

export default function Summary({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { lang, t } = useLang();
  const [rep, setRep] = useState<CloseResult | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [sums, setSums] = useState<Record<string, MemberSummary>>({});
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      const [r, g] = await Promise.all([api.report(id), api.group()]);
      setRep(r); setGroup(g);
      const list = await Promise.all(g.members.map((m) => api.summary(id, m.id)));
      setSums(Object.fromEntries(list.map((x) => [x.member_id, x])));
    })().catch((e) => setErr(String(e.message)));
  }, [id]);

  if (err) return <Page><p className="rounded-card bg-danger-soft p-3 text-danger">{err}</p></Page>;
  if (!rep || !group) return <Page><p className="text-muted">…</p></Page>;

  const m = rep.meeting;
  const tot = rep.totals;
  const absent = group.members.filter((x) => !m.present_member_ids.includes(x.id));
  const card = "print-card mb-4 rounded-card border border-line bg-surface shadow-card";
  const diff = rep.difference;
  const name = (x: { name_hi: string; name_en: string }) => t(x.name_hi, x.name_en);

  return (
    <>
      <Cover back="/" kicker={name(group)}
        title={t(`बैठक पूरी हुई, ${dateHi(m.date)}`, `Meeting complete, ${dateEn(m.date)}`)}
        sub={t(`${group.members.length} में से ${m.present_member_ids.length} हाज़िर`, `${m.present_member_ids.length} of ${group.members.length} present`)} />
      <Page>
        <section className={card}>
          <div className="grid grid-cols-3 divide-x divide-line">
            {[{ v: tot.savings, hi: "बचत", en: "Savings" }, { v: tot.repayment, hi: "किस्त", en: "Instalments" }, { v: tot.interest, hi: "ब्याज", en: "Interest" }].map((x) => (
              <div key={x.en} className="px-3 py-3">
                <p className="num text-xl font-bold leading-tight">{inr(x.v)}</p>
                <p className="text-xs text-muted">{t(x.hi, x.en)}</p>
              </div>
            ))}
          </div>
          <div className="flex items-baseline justify-between border-t border-line px-4 py-3">
            <span className="text-base">{t("कुल जमा", "Total collected")}</span><span className="num text-2xl font-bold">{inr(tot.collected)}</span>
          </div>
          <div className={`border-t px-4 py-3 ${diff === 0 ? "border-line bg-ok-soft text-ok" : "border-danger/30 bg-danger-soft text-danger"}`}>
            <p className="text-base font-semibold">
              {diff === 0 ? t("डिब्बा ठीक है", "Cash box matches") : t(`डिब्बे में ${inr(Math.abs(diff))} ${diff < 0 ? "कम" : "ज़्यादा"}`, `Cash box ${inr(Math.abs(diff))} ${diff < 0 ? "short" : "extra"}`)}
            </p>
            <p className="text-sm">{t(`गिने गए ${inr(rep.cash_in_box)}`, `Counted ${inr(rep.cash_in_box)}`)}</p>
          </div>
          {absent.length > 0 && (
            <p className="border-t border-line px-4 py-2 text-sm">{t("नहीं आईं", "Absent")}: {absent.map(name).join(", ")}</p>
          )}
        </section>

        {rep.gaps.some((x) => x.member_id) && (
          <section className={`${card} border-accent bg-accent-soft p-4`}>
            <p className="mb-1 text-sm font-medium text-warning">{t("इस बैठक में जो रह गया", "Left open at this meeting")}</p>
            {rep.gaps.filter((x) => x.member_id).map((x, i) => <p key={i} className="text-base">{t(x.text_hi, x.text_en)}</p>)}
            <p className="mt-1 text-sm text-muted">{t("अगली बैठक में सबसे पहले यही पूछिए।", "Ask about these first at the next meeting.")}</p>
          </section>
        )}

        {m.decisions_hi.length > 0 && (
          <section className={`${card} p-4`}>
            <p className="mb-1 text-sm font-medium text-bahi">{t("फ़ैसले", "Decisions")}</p>
            {m.decisions_hi.map((d, i) => <p key={i} className="text-base">{t(d, m.decisions_en[i])}</p>)}
          </section>
        )}

        <h2 className="mt-6 text-lg">{t("सदस्यों का हिसाब", "Member balances")}</h2>
        <p className="mb-3 text-sm text-muted">{t("स्पीकर दबाकर हिसाब सुनाइए, या WhatsApp पर भेजिए।", "Tap the speaker to read a balance aloud, or send it on WhatsApp.")}</p>
        <section className={`${card} overflow-hidden`}>
          <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 border-b border-line bg-bg px-4 py-2 text-xs font-medium text-muted">
            <span>{t("सदस्य", "Member")}</span><span className="w-[76px] text-right">{t("कुल बचत", "Savings")}</span><span className="w-[76px] text-right">{t("बाकी लोन", "Loan left")}</span>
          </div>
          {group.members.map((mem) => {
            const s = sums[mem.id];
            const mine = m.entries.filter((e) => e.member_id === mem.id);
            const off = !m.present_member_ids.includes(mem.id);
            return (
              <div key={mem.id} className="print-card border-b border-line px-4 py-3 last:border-b-0">
                <div className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-3">
                  <span className="min-w-0 text-base font-medium">{name(mem)}</span>
                  <span className="num w-[76px] text-right text-base font-bold">{inr(mem.savings_total)}</span>
                  <span className={`num w-[76px] text-right text-base font-bold ${mem.loan_outstanding ? "" : "text-muted/60"}`}>{mem.loan_outstanding ? inr(mem.loan_outstanding) : "—"}</span>
                </div>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <span className="text-sm text-muted">
                    {off ? t("आज नहीं आईं", "Absent today") : mine.length
                      ? `${t("आज", "Today")}: ${mine.map((e) => `${t(TYPE_HI[e.type], EN[e.type])} ${inr(e.amount)}`).join(", ")}`
                      : t("आज कुछ जमा नहीं", "Nothing paid today")}
                  </span>
                  <span className="no-print flex shrink-0 gap-1">
                    <button onClick={() => s && speak(t(s.speak_text_hi, s.text_en), lang)} aria-label={`${mem.name_en}: ${t("सुनें", "Play")}`} className="grid h-11 w-11 place-items-center rounded-full text-primary hover:bg-primary-soft"><Volume2 size={20} /></button>
                    {s && <a href={`https://wa.me/?text=${encodeURIComponent(t(s.share_text_hi, s.text_en))}`} target="_blank" rel="noreferrer" aria-label={`${mem.name_en}: WhatsApp`} className="grid h-11 w-11 place-items-center rounded-full text-ok hover:bg-ok-soft"><MessageCircle size={20} /></a>}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        <h2 className="mb-3 mt-6 text-lg">{t("बैठक का ब्योरा", "Minutes")}</h2>
        <section className={`${card} p-4`}>
          <p className="text-base leading-relaxed">{t(rep.minutes_hi, rep.minutes_en)}</p>
        </section>

        <Link href="/" className={buttonClass("primary", "no-print mt-6 w-full")}><Home size={20} /> {t("होम पर जाएँ", "Back to home")}</Link>

        <div className="no-print mt-6 border-t border-line pt-4">
          <p className="mb-2 text-sm text-muted">{t("अधिकारी और LokOS में भरने के लिए", "For officers and LokOS data entry")}</p>
          <div className="grid grid-cols-2 gap-2">
            <a href={api.csvUrl(id)} className={buttonClass("secondary")}><Download size={18} /> CSV</a>
            <button onClick={() => window.print()} className={buttonClass("secondary")}><Printer size={18} /> {t("प्रिंट", "Print")}</button>
          </div>
          <p className="mt-2 text-xs text-muted">{t("CSV, LokOS बैठक के क्रम में है। यह LokOS की आधिकारिक इम्पोर्ट फ़ाइल नहीं है।", "The CSV is arranged in LokOS meeting order. It is not an official LokOS import file.")}</p>
        </div>
      </Page>
    </>
  );
}
