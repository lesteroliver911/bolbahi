"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, Check, ChevronRight, CircleAlert, X } from "lucide-react";
import { Card, Cover, Page, Tabs } from "@/components/ui";
import { api } from "@/lib/api";
import type { Group, Health, PortfolioRow } from "@/lib/engine/types";
import { TYPE_EN, TYPE_HI } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { useLang } from "@/lib/lang";

const gradeCls = (g: string) => (g === "A" || g === "B" ? "bg-ok-soft text-ok" : g === "C" ? "bg-accent-soft text-warning" : "bg-danger-soft text-danger");
type Tab = "groups" | "grade" | "follow" | "trail";

export default function Officer() {
  const { t } = useLang();
  const [tab, setTab] = useState<Tab>("groups");
  const [h, setH] = useState<Health | null>(null);
  const [g, setG] = useState<Group | null>(null);
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  useEffect(() => {
    api.group().then((x) => { setG(x); api.health(x.id).then(setH); });
    api.portfolio().then(setRows);
  }, []);

  const eligible = rows.filter((r) => r.grade === "A" || r.grade === "B").length;

  return (
    <>
      <Cover back="/" kicker={t("अधिकारी और बैंक के लिए", "For officers and banks")} title={t("समूहों का हिसाब", "Group books")} />
      <Tabs<Tab> value={tab} onChange={setTab} tabs={[
        { id: "groups", hi: "समूह", en: "Groups" },
        { id: "grade", hi: "ग्रेड", en: "Grade" },
        { id: "follow", hi: "बकाया", en: "Follow up" },
        { id: "trail", hi: "आधार", en: "Trail" },
      ]} />
      <Page>
        {!h || !g ? <p className="text-muted">…</p> : (
          <>
            {tab === "groups" && (
              <>
                <Card className="mb-4">
                  <div className="grid grid-cols-2 divide-x divide-line">
                    <div className="px-4 py-3">
                      <p className="num text-xl font-bold leading-tight">{eligible} / {rows.length}</p>
                      <p className="text-xs text-muted">{t("ग्रेड A या B, बैंक लोन के लायक", "Graded A or B, ready for a bank loan")}</p>
                    </div>
                    <div className="px-4 py-3">
                      <p className="num text-xl font-bold leading-tight">{inr(rows.reduce((a, r) => a + r.overdue, 0))}</p>
                      <p className="text-xs text-muted">{t("छह महीने में किस्त बकाया", "Instalments missed, six months")}</p>
                    </div>
                  </div>
                </Card>
                <Card className="divide-y divide-line overflow-hidden">
                  {rows.map((r) => {
                    const body = (
                      <>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium leading-snug">{t(r.name_hi, r.name_en)}</span>
                          <span className="block text-sm text-muted">{t(r.village_hi, r.village_en)}</span>
                        </span>
                        {r.live
                          ? <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary">{t("इस ऐप से", "Live")}</span>
                          : <span className="text-xs text-muted">{t("नमूना", "Sample")}</span>}
                        <span className={`num w-16 shrink-0 rounded-full py-0.5 text-center text-sm font-bold ${gradeCls(r.grade)}`}>{r.grade} · {r.marks}</span>
                        {r.live && <ChevronRight size={18} className="shrink-0 text-muted" />}
                      </>
                    );
                    return r.live
                      ? <button key={r.id} onClick={() => setTab("grade")} className="flex w-full items-center gap-3 bg-primary-soft/40 px-4 py-3 text-left">{body}</button>
                      : <div key={r.id} className="flex items-center gap-3 px-4 py-3">{body}</div>;
                  })}
                </Card>
              </>
            )}

            {tab === "grade" && (
              <>
                <h2 className="mb-2 text-lg">{t(g.name_hi, g.name_en)}</h2>
                <Card className="mb-4 p-4">
                  <div className="flex items-end justify-between gap-3">
                    <p className="num text-3xl font-bold leading-none text-primary">{h.score}<span className="text-lg font-normal text-muted">/100</span></p>
                    <p className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${gradeCls(h.grade)}`}>
                      {h.bank_ready ? <BadgeCheck size={16} /> : <CircleAlert size={16} />}
                      {t(`ग्रेड ${h.grade}`, `Grade ${h.grade}`)}{h.bank_ready ? t(", लोन के लायक", ", loan ready") : ""}
                    </p>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
                    <span className="text-sm text-muted">{t("पहला बैंक लोन, नियम से", "First bank loan, by the rule")}</span>
                    <span className="num text-lg font-bold">{inr(h.first_loan)}</span>
                  </div>
                </Card>

                <Card className="mb-4 p-4">
                  {h.lines.map((l) => (
                    <div key={l.key} className="mb-3 last:mb-0">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{t(l.label_hi, l.label_en)}</span>
                        <span className="num shrink-0 font-bold">{l.marks}<span className="font-normal text-muted"> / {l.max}</span></span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg">
                        <div className={`h-full rounded-full ${l.marks >= l.max * 0.8 ? "bg-primary" : "bg-accent"}`} style={{ width: `${(l.marks / l.max) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                </Card>

                <h3 className="mb-2 text-base">{t("पंचसूत्र", "Panchasutra")}</h3>
                <Card className="divide-y divide-line overflow-hidden">
                  {h.panchasutra.map((p) => (
                    <div key={p.key} className="flex items-center gap-3 px-4 py-2.5">
                      <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${p.ok ? "bg-ok-soft text-ok" : "bg-accent-soft text-warning"}`}>{p.ok ? <Check size={14} /> : <X size={14} />}</span>
                      <span className="flex-1 text-sm">{t(p.label_hi, p.label_en)}</span>
                      <span className="num text-sm font-semibold">{t(p.value_hi, p.value_en)}</span>
                    </div>
                  ))}
                </Card>
                <p className="mt-3 text-xs text-muted">{t("केवल संकेत, क्रेडिट का फ़ैसला नहीं।", "Indicative only, not a credit decision.")}</p>
              </>
            )}

            {tab === "follow" && (
              <>
                <h2 className="mb-2 text-lg">{t("किससे बात करनी है", "Who to follow up with")}</h2>
                <Card className="mb-5 divide-y divide-line overflow-hidden">
                  {h.follow_up.length === 0 && <p className="px-4 py-3 text-ok">{t("किसी की किस्त नहीं छूटी।", "No instalment was missed.")}</p>}
                  {h.follow_up.map((f) => (
                    <div key={f.member_id} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                      <span>
                        <span className="font-medium">{t(f.name_hi, f.name_en)}</span>
                        <span className="block text-sm text-muted">{t(`${f.missed} बार छूटी`, `Missed ${f.missed} ${f.missed === 1 ? "time" : "times"}`)}</span>
                      </span>
                      <span className="num font-bold text-danger">{inr(f.overdue)}</span>
                    </div>
                  ))}
                </Card>
                <h2 className="mb-2 text-lg">{t("हाल की बैठकें", "Recent meetings")}</h2>
                <Card className="divide-y divide-line overflow-hidden">
                  {[...h.recent_meetings].reverse().map((m) => (
                    <div key={m.date} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                      <span className="w-20">{t(dateHi(m.date), dateEn(m.date))}</span>
                      <span className="num flex-1 text-right font-semibold">{inr(m.collected)}</span>
                      <span className={`w-24 text-right ${m.tallied ? "text-ok" : "font-medium text-warning"}`}>{m.tallied ? t("डिब्बा गिना", "Counted") : t("नहीं गिना", "Not counted")}</span>
                    </div>
                  ))}
                </Card>
              </>
            )}

            {tab === "trail" && (
              <>
                <h2 className="text-lg">{t("हर रकम किस बात से आई", "Where each figure came from")}</h2>
                <p className="mb-3 text-sm text-muted">{t("पिछली बैठक, बोले गए वाक्य के साथ", "Last meeting, with the sentence that was spoken")}</p>
                <Card className="divide-y divide-line overflow-hidden">
                  {h.trail.length === 0 && <p className="px-4 py-3 text-muted">{t("अभी कोई बैठक दर्ज नहीं।", "No meeting recorded yet.")}</p>}
                  {h.trail.map((e, i) => (
                    <div key={i} className="px-4 py-2">
                      <div className="flex items-baseline justify-between gap-3 text-sm">
                        <span className="font-medium">{t(e.name_hi, e.name_en)}, {t(TYPE_HI[e.type], TYPE_EN[e.type])}</span>
                        <span className="num font-semibold">{inr(e.amount)}</span>
                      </div>
                      <p className="text-xs text-muted">{e.source_text === "tap" ? t("बटन से भरा गया", "Entered by tap") : `“${e.source_text}”`}</p>
                    </div>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </Page>
    </>
  );
}
