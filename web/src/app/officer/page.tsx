"use client";
import { useEffect, useState } from "react";
import { BadgeCheck, Check, CircleAlert, X } from "lucide-react";
import { Cover, Page } from "@/components/ui";
import { api } from "@/lib/api";
import type { Group, Health, PortfolioRow } from "@/lib/engine/types";
import { TYPE_EN, TYPE_HI } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { useLang } from "@/lib/lang";

const gradeCls = (g: string) => (g === "A" || g === "B" ? "bg-ok-soft text-ok" : g === "C" ? "bg-accent-soft text-warning" : "bg-danger-soft text-danger");
const card = "rounded-card border border-line bg-surface shadow-card";

export default function Officer() {
  const { t } = useLang();
  const [h, setH] = useState<Health | null>(null);
  const [g, setG] = useState<Group | null>(null);
  const [rows, setRows] = useState<PortfolioRow[]>([]);
  useEffect(() => {
    api.group().then((x) => { setG(x); api.health(x.id).then(setH); });
    api.portfolio().then(setRows);
  }, []);
  if (!h || !g) return <Page wide><p className="text-muted">…</p></Page>;

  const eligible = rows.filter((r) => r.grade === "A" || r.grade === "B").length;
  const sum = (f: (r: PortfolioRow) => number) => rows.reduce((a, r) => a + f(r), 0);

  return (
    <>
      <Cover back="/" kicker={t("अधिकारी और बैंक के लिए", "For officers and banks")} title={t("समूहों का हिसाब, एक नज़र में", "Group books at a glance")}
        sub={t("हर अंक किसी बैठक में बोली गई बात से आता है।", "Every figure comes from something said at a meeting.")} />
      <Page wide>
        {/* Block view: where to look first */}
        <section className={`${card} mb-6 overflow-hidden`}>
          <div className="grid grid-cols-2 divide-x divide-y divide-line md:grid-cols-4 md:divide-y-0">
            {[
              { v: String(rows.length), hi: "समूह", en: "Groups" },
              { v: `${eligible} / ${rows.length}`, hi: "ग्रेड A या B (बैंक लोन के लायक)", en: "Graded A or B (considered for a bank loan)" },
              { v: inr(sum((r) => r.loans_outstanding)), hi: "सदस्यों पर लोन बाकी", en: "Loans out to members" },
              { v: inr(sum((r) => r.overdue)), hi: "छह महीने में किस्त बकाया", en: "Instalments missed in six months" },
            ].map((x) => (
              <div key={x.en} className="px-4 py-3">
                <p className="num text-xl font-bold leading-tight">{x.v}</p>
                <p className="mt-0.5 text-xs text-muted">{t(x.hi, x.en)}</p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="bg-bg text-xs text-muted">
                <tr>
                  <th className="px-4 py-2 font-normal">{t("समूह", "Group")}</th>
                  <th className="font-normal">{t("ग्रेड", "Grade")}</th>
                  <th className="text-right font-normal">{t("बैठकें", "Meetings")}</th>
                  <th className="text-right font-normal">{t("डिब्बा गिना", "Cash counted")}</th>
                  <th className="text-right font-normal">{t("किस्त वापसी", "Repayment")}</th>
                  <th className="px-4 text-right font-normal">{t("बकाया", "Missed")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className={`border-t border-line ${r.live ? "bg-primary-soft" : ""}`}>
                    <td className="px-4 py-2.5">
                      <span className="font-medium">{t(r.name_hi, r.name_en)}</span>
                      <span className="block text-xs text-muted">{t(r.village_hi, r.village_en)}, {t(`${r.members} सदस्य`, `${r.members} members`)}{r.live ? t(" · इस ऐप में दर्ज", " · recorded in this app") : ""}</span>
                    </td>
                    <td><span className={`num inline-block rounded-full px-2.5 py-0.5 font-bold ${gradeCls(r.grade)}`}>{r.grade} · {r.marks}</span></td>
                    <td className={`num text-right ${r.held < r.required ? "font-bold text-danger" : ""}`}>{r.held}/{r.required}</td>
                    <td className={`num text-right ${r.tallied < r.held ? "font-bold text-warning" : ""}`}>{r.tallied}/{r.held}</td>
                    <td className={`num text-right ${r.repayment_pct < 80 ? "font-bold text-danger" : ""}`}>{r.repayment_pct}%</td>
                    <td className="num px-4 text-right">{r.overdue ? inr(r.overdue) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-line px-4 py-2 text-sm text-muted">{t(
            "पहली पंक्ति असली है: वह इस ऐप की बैठकों से बनी है। बाकी सात नमूना समूह हैं, उसी ग्रेडिंग शीट से जाँचे गए।",
            "The first row is live: it is built from meetings recorded in this app. The other seven are sample groups, marked on the same grading sheet.",
          )}</p>
        </section>

        <h2 className="mb-3 text-xl">{t(g.name_hi, g.name_en)}</h2>
        <div className="mb-5 grid gap-4 md:grid-cols-[260px_1fr]">
          <section className={`${card} p-5`}>
            <p className="text-sm text-muted">{t("ग्रेडिंग शीट पर अंक", "Marks on the grading sheet")}</p>
            <p className="num text-3xl font-bold leading-none text-primary">{h.score}<span className="text-xl font-normal text-muted">/100</span></p>
            <p className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-medium ${gradeCls(h.grade)}`}>
              {h.bank_ready ? <BadgeCheck size={18} /> : <CircleAlert size={18} />}
              {t(`ग्रेड ${h.grade}`, `Grade ${h.grade}`)}: {h.bank_ready ? t("बैंक लोन के लायक", "considered for a bank loan") : t("अभी बैंक लोन के लायक नहीं", "not yet considered for a bank loan")}
            </p>
            <p className="mt-3 text-sm text-muted">{t("A: 80 या ज़्यादा। B: 70 से 79। C: 60 से 69। D: 60 से कम। बैंक सिर्फ़ A और B देखता है।", "A: 80 or more. B: 70 to 79. C: 60 to 69. D: under 60. Only A and B are considered for credit linkage.")}</p>
            <div className="mt-4 border-t border-line pt-3">
              <p className="text-sm text-muted">{t("पहला बैंक लोन, नियम के हिसाब से", "First bank loan, by the rule")}</p>
              <p className="num text-xl font-bold">{inr(h.first_loan)}</p>
              <p className="text-sm text-muted">{t(`समूह के पैसे ${inr(h.corpus)} का 6 गुना, या ₹1.5 लाख, जो ज़्यादा हो`, `6 times the group's corpus of ${inr(h.corpus)}, or ₹1.5 lakh, whichever is higher`)}</p>
            </div>
            <p className="mt-4 text-sm text-warning">{t("केवल संकेत। यह क्रेडिट का फ़ैसला नहीं है।", "Indicative only. Not a credit decision.")}</p>
          </section>

          <section className={`${card} p-5`}>
            <p className="mb-3 text-sm text-muted">{t("पिछली छह बैठकों से, हर पंक्ति के अंक और उसका आधार", "From the last six meetings: marks for each line and what they rest on")}</p>
            {h.lines.map((l) => (
              <div key={l.key} className="mb-3.5 last:mb-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{t(l.label_hi, l.label_en)}</span>
                  <span className="num shrink-0 text-base font-bold">{l.marks}<span className="text-sm font-normal text-muted"> / {l.max}</span></span>
                </div>
                <div className="my-1 h-2 overflow-hidden rounded-full bg-bg">
                  <div className={`h-full rounded-full ${l.marks >= l.max * 0.8 ? "bg-primary" : "bg-accent"}`} style={{ width: `${(l.marks / l.max) * 100}%` }} />
                </div>
                <p className="text-sm text-muted">{t(l.basis_hi, l.basis_en)}</p>
              </div>
            ))}
          </section>
        </div>

        <section className={`${card} mb-5 p-5`}>
          <h3 className="mb-1 text-lg">{t("पंचसूत्र", "Panchasutra")}</h3>
          <p className="mb-3 text-sm text-muted">{t("बैंक लोन के लिए समूह को ये पाँच बातें निभानी होती हैं।", "The five practices a group must follow to be eligible for bank credit.")}</p>
          <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-5">
            {h.panchasutra.map((p) => (
              <div key={p.key} className={`rounded-xl border p-3 ${p.ok ? "border-ok-soft bg-ok-soft" : "border-accent bg-accent-soft"}`}>
                <p className={`flex items-center gap-1.5 text-sm font-medium ${p.ok ? "text-ok" : "text-warning"}`}>{p.ok ? <Check size={16} /> : <X size={16} />}{t(p.label_hi, p.label_en)}</p>
                <p className="num mt-1 text-base font-bold">{t(p.value_hi, p.value_en)}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mb-5 grid gap-4 md:grid-cols-2">
          <section className={`${card} overflow-hidden`}>
            <h3 className="px-5 pt-4 text-lg">{t("किससे बात करनी है", "Who to follow up with")}</h3>
            <p className="px-5 pb-2 text-sm text-muted">{t("छह महीने में जिनकी किस्त छूटी या कम आई।", "Members whose instalment was missed or short in the last six months.")}</p>
            {h.follow_up.length === 0 && <p className="px-5 pb-4 text-ok">{t("किसी की किस्त नहीं छूटी।", "No instalment was missed.")}</p>}
            {h.follow_up.map((f) => (
              <div key={f.member_id} className="flex items-baseline justify-between gap-3 border-t border-line px-5 py-2.5">
                <span>
                  <span className="font-medium">{t(f.name_hi, f.name_en)}</span>
                  <span className="block text-sm text-muted">{t(`${f.missed} बार। बाकी लोन ${inr(f.loan_outstanding)}`, `${f.missed} ${f.missed === 1 ? "time" : "times"}. Loan left ${inr(f.loan_outstanding)}`)}</span>
                </span>
                <span className="num text-base font-bold text-danger">{inr(f.overdue)}</span>
              </div>
            ))}
          </section>

          <section className={`${card} overflow-hidden`}>
            <h3 className="px-5 pt-4 text-lg">{t("हाल की बैठकें", "Recent meetings")}</h3>
            <table className="w-full text-left text-sm">
              <thead className="bg-bg text-xs text-muted"><tr><th className="px-5 py-2 font-normal">{t("तारीख", "Date")}</th><th className="font-normal">{t("हाज़िर", "Present")}</th><th className="text-right font-normal">{t("जमा", "Collected")}</th><th className="px-5 text-right font-normal">{t("डिब्बा", "Cash")}</th></tr></thead>
              <tbody>
                {[...h.recent_meetings].reverse().map((m) => (
                  <tr key={m.date} className="border-t border-line">
                    <td className="px-5 py-2.5">{t(dateHi(m.date), dateEn(m.date))}</td>
                    <td className="num">{t(`${m.total} में से ${m.present}`, `${m.present} of ${m.total}`)}</td>
                    <td className="num text-right font-semibold">{inr(m.collected)}</td>
                    <td className={`px-5 text-right text-sm ${m.tallied ? "text-ok" : "font-medium text-warning"}`}>{m.tallied ? t("गिना", "counted") : t("नहीं गिना", "not counted")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>

        {h.trail.length > 0 && (
          <section className={`${card} mb-5 overflow-hidden`}>
            <h3 className="px-5 pt-4 text-lg">{t("पिछली बैठक: हर रकम किस बात से आई", "Last meeting: where each figure came from")}</h3>
            <p className="px-5 pb-2 text-sm text-muted">{t("हर एंट्री के साथ वह वाक्य रखा जाता है जो बही-लेखिका ने बोला।", "Each entry keeps the sentence the bookkeeper spoke, so a figure can be checked without the paper register.")}</p>
            {h.trail.map((e, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto] gap-x-3 border-t border-line px-5 py-2">
                <span>{t(e.name_hi, e.name_en)}, {t(TYPE_HI[e.type], TYPE_EN[e.type])}</span>
                <span className="num text-right font-semibold">{inr(e.amount)}</span>
                <span className="col-span-2 text-sm text-muted">{e.source_text === "tap" ? t("बटन से भरा गया", "Entered by tap") : `“${e.source_text}”`}</span>
              </div>
            ))}
          </section>
        )}

        <p className="text-sm text-muted">{t(
          "अंक एक राज्य की SHG ग्रेडिंग शीट (नए बैंक लिंकेज के लिए, 100 अंक, पिछले छह महीने) की तरह जोड़े गए हैं। असली ग्रेडिंग संघ या ब्लॉक के कर्मचारी करते हैं; यह वही जोड़ पहले से दिखाता है, ताकि समूह और अधिकारी जानें कहाँ ध्यान देना है। लोन की रकम RBI के DAY-NRLM मास्टर सर्कुलर के नियम से है। यह क्रेडिट तय नहीं करता।",
          "Marks follow a state SHG grading sheet for fresh bank linkage (100 marks, last six months). The real grading is done by federation or block staff; this shows the same sum early, so the group and the officer know where to look. The loan figure uses the rule in RBI's DAY-NRLM master circular. It does not decide credit. Sources are in docs/RESEARCH.md.",
        )}</p>
      </Page>
    </>
  );
}
