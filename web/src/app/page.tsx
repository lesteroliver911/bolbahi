"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronRight, Ear, Mic, MousePointerClick, Play } from "lucide-react";
import { Card, Cover, Label, Page } from "@/components/ui";
import { api } from "@/lib/api";
import type { Group, Health } from "@/lib/engine/types";
import { dateEn, dateHi, inr } from "@/lib/format";
import { useLang } from "@/lib/lang";
import { S } from "@/lib/strings";

export default function Home() {
  const { t } = useLang();
  const [group, setGroup] = useState<Group | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    api.group().then((g) => { setGroup(g); api.health(g.id).then(setHealth); }).catch((e) => setErr(String(e.message)));
  }, []);

  const sum = (f: (m: Group["members"][number]) => number) => (group ? group.members.reduce((a, m) => a + f(m), 0) : 0);
  const last = health?.recent_meetings[health.recent_meetings.length - 1];

  return (
    <>
      <Cover
        kicker={t("बोल बही", "BolBahi")}
        title={group ? t(group.name_hi, group.name_en) : "…"}
        sub={group ? t(group.village_hi, group.village_en) : ""}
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
          {group && (
            <p className="border-t border-line px-3 py-2 text-sm text-muted">
              {t(`${group.members.length} सदस्य`, `${group.members.length} members`)}
              {last && t(`, पिछली बैठक ${dateHi(last.date)}`, `, last meeting ${dateEn(last.date)}`)}
            </p>
          )}
        </Card>

        <Link href="/meeting" className="mb-6 flex min-h-20 items-center gap-4 rounded-card bg-primary p-4 text-white shadow-card">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white text-primary"><Mic size={26} /></span>
          <Label hi={S.startLive.hi} en={S.startLive.en} subHi="माइक दबाकर बोलिए" subEn="Tap the mic and speak" light />
        </Link>

        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{t("नमूना बैठक, माइक की ज़रूरत नहीं", "Sample meetings, no mic needed")}</p>
        <Card className="mb-6 divide-y divide-line overflow-hidden">
          {[
            { mode: "1", walk: "walk", icon: <Play size={18} fill="currentColor" />, tone: "bg-accent-soft text-warning",
              hi: "बोलकर भरी बैठक", en: "Meeting, step by step", subHi: "ऐप बताता है आगे क्या बोलना है", subEn: "The app tells her what to say next" },
            { mode: "assistant", walk: "walk-assistant", icon: <Ear size={20} />, tone: "bg-bahi-soft text-bahi",
              hi: "सहायक वाली बैठक", en: "Meeting with the assistant", subHi: "पूरी बैठक सुनता है, बातचीत छोड़ देता है", subEn: "Listens to the whole room, leaves out the chatter" },
          ].map((x) => (
            <div key={x.mode} className="px-4 py-3">
              <div className="flex items-center gap-3">
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${x.tone}`}>{x.icon}</span>
                <span className="min-w-0 flex-1"><Label hi={x.hi} en={x.en} subHi={x.subHi} subEn={x.subEn} /></span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 pl-[52px]">
                <Link href={`/meeting?demo=${x.walk}`} className="flex h-11 items-center justify-center gap-1.5 rounded-control bg-primary text-sm font-semibold text-white">
                  <MousePointerClick size={16} />{t("क्लिक करके देखें", "Click through")}
                </Link>
                <Link href={`/meeting?demo=${x.mode}`} className="flex h-11 items-center justify-center gap-1.5 rounded-control border border-line bg-surface text-sm font-medium">
                  <Play size={15} />{t("अपने आप चलाएँ", "Play by itself")}
                </Link>
              </div>
            </div>
          ))}
        </Card>

        <Link href="/officer" className="flex min-h-16 items-center justify-between gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
          <Label hi={S.officer.hi} en={S.officer.en}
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
