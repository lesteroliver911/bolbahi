"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Ear, Mic } from "lucide-react";
import { Card, Cover, Label, Page } from "@/components/ui";
import { api } from "@/lib/api";
import type { Group, Health } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { useLang } from "@/lib/lang";

export default function Home() {
  const { t } = useLang();
  const [group, setGroup] = useState<Group | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.group().then((g) => { setGroup(g); api.health(g.id).then(setHealth); }).catch((e) => setErr(String(e.message)));
  }, []);

  const sum = (f: (m: Group["members"][number]) => number) => (group ? group.members.reduce((a, m) => a + f(m), 0) : 0);
  const past = health ? [...health.recent_meetings].reverse().slice(0, 3) : [];

  return (
    <>
      <Cover
        kicker={t("बोल बही", "BolBahi")}
        title={group ? t(group.name_hi, group.name_en) : "…"}
        sub={group ? `${t(group.village_hi, group.village_en)} · ${t(`${group.members.length} सदस्य`, `${group.members.length} members`)}` : ""}
      />
      <Page>
        {err && <p className="mb-3 rounded-card bg-danger-soft p-3 text-sm text-danger">{err}</p>}

        <Card className="mb-4">
          <div className="grid grid-cols-3 divide-x divide-line">
            {[
              { v: sum((m) => m.savings_total), hi: "कुल बचत", en: "Savings" },
              { v: sum((m) => m.loan_outstanding), hi: "लोन बाकी", en: "Loans out" },
              { v: group?.bank_balance ?? 0, hi: "बैंक में", en: "In bank" },
            ].map((x) => (
              <div key={x.en} className="px-3 py-3">
                <p className="num text-xl font-bold leading-tight">{inr(x.v)}</p>
                <p className="text-xs text-muted">{t(x.hi, x.en)}</p>
              </div>
            ))}
          </div>
        </Card>

        <div className="mb-6 grid gap-3">
          <Link href="/meeting" className="flex min-h-20 items-center gap-4 rounded-card bg-primary p-4 text-white shadow-card">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-primary"><Mic size={24} /></span>
            <Label hi="बैठक शुरू करें" en="Start meeting" subHi="एक-एक करके बोलिए, ऐप बताएगा आगे क्या" subEn="Step by step, the app tells you what's next" light />
          </Link>
          <Link href="/meeting?mode=listen" className="flex min-h-20 items-center gap-4 rounded-card bg-bahi p-4 text-white shadow-card">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-bahi"><Ear size={24} /></span>
            <Label hi="बैठक सुनने दें" en="Let it listen" subHi="पूरी बैठक सुनता है, कुछ छूटा तो बताता है" subEn="Listens to the whole meeting, speaks up if something is missed" light />
          </Link>
        </div>

        {past.length > 0 && (
          <>
            <h2 className="mb-2 text-base">{t("पिछली बैठकें", "Past meetings")}</h2>
            <Card className="mb-6 divide-y divide-line overflow-hidden">
              {past.map((m) => {
                const row = (
                  <>
                    <span className="flex-1">
                      <span className="block font-medium">{t(dateHi(m.date), dateEn(m.date))}</span>
                      <span className="block text-sm text-muted">{t(`${m.total} में से ${m.present} हाज़िर`, `${m.present} of ${m.total} present`)}</span>
                    </span>
                    <span className="num font-semibold">{inr(m.collected)}</span>
                    <span className={`w-20 text-right text-sm ${m.tallied ? "text-ok" : "text-warning"}`}>{m.tallied ? t("डिब्बा गिना", "Counted") : t("नहीं गिना", "Not counted")}</span>
                    {m.id ? <ChevronRight size={18} className="shrink-0 text-muted" /> : <span className="w-[18px] shrink-0" />}
                  </>
                );
                return m.id
                  ? <Link key={m.date + m.id} href={`/summary/${m.id}`} className="flex items-center gap-3 px-4 py-3">{row}</Link>
                  : <div key={m.date} className="flex items-center gap-3 px-4 py-3">{row}</div>;
              })}
            </Card>
          </>
        )}

        <Link href="/officer" className="flex min-h-16 items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
          <Label hi="हमारे समूह का ग्रेड" en="Our group's grade"
            subHi={health?.improve ? `आगे बढ़ने के लिए: ${health.improve.hi}` : "बैंक और अधिकारी यही देखते हैं"}
            subEn={health?.improve ? `To move up: ${health.improve.en}` : "What banks and officers look at"} />
          <span className="flex shrink-0 items-center gap-2">
            {health && <span className="num rounded-full bg-primary-soft px-2.5 py-0.5 text-sm font-bold text-primary">{health.grade} · {health.score}/100</span>}
            <ChevronRight size={20} className="text-muted" />
          </span>
        </Link>

      </Page>

    </>
  );
}
