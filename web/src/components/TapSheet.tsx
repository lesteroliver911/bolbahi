"use client";
// Tap mode: member → type → amount. Also used to edit or remove an existing entry.
import { useState } from "react";
import { Check, Trash2 } from "lucide-react";
import { NumberPad } from "./NumberPad";
import { Button, Sheet } from "./ui";
import { useLang } from "@/lib/lang";
import type { Entry, EntryType, Member } from "@/lib/engine/types";

const TYPES: EntryType[] = ["savings", "repayment", "interest", "fine", "loan_disbursed"];
const TYPE_LABEL: Record<EntryType, { hi: string; en: string }> = {
  savings: { hi: "बचत", en: "Savings" }, repayment: { hi: "किस्त", en: "Instalment" },
  interest: { hi: "ब्याज", en: "Interest" }, fine: { hi: "जुर्माना", en: "Fine" },
  loan_disbursed: { hi: "नया लोन", en: "New loan" },
};

export type TapResult = { member_id: string; type: EntryType; amount: number; months?: number };

export function TapSheet({
  members, edit, memberOf, onDone, onRemove, onClose,
}: {
  members: Member[]; edit?: Entry; memberOf?: Member;
  onDone: (r: TapResult) => void; onRemove?: () => void; onClose: () => void;
}) {
  const { t } = useLang();
  const [member, setMember] = useState<Member | null>(memberOf ?? null);
  const [type, setType] = useState<EntryType | null>(edit?.type ?? null);
  const [amount, setAmount] = useState(edit ? String(edit.amount) : "");
  const [months, setMonths] = useState("10");
  const [sure, setSure] = useState(false);

  const step = !member ? 1 : !type ? 2 : 3;
  const name = member ? t(member.name_hi, member.name_en) : "";
  const title = edit ? t(`${name}: बदलें`, `${name}: edit`)
    : step === 1 ? t("किसका पैसा?", "Whose money?")
    : step === 2 ? t(`${name}: क्या है?`, `${name}: what is it?`)
    : t(`${name}: कितना?`, `${name}: how much?`);
  const tile = "min-h-14 rounded-card border border-line bg-surface p-3 text-left text-base font-medium shadow-card active:border-primary";

  return (
    <Sheet onClose={onClose} label={t("टैप से भरें", "Tap instead")} title={title}>

      {step === 1 && (
        <div className="grid grid-cols-2 gap-2">
          {members.map((m) => <button key={m.id} onClick={() => setMember(m)} className={tile}>{t(m.name_hi, m.name_en)}</button>)}
        </div>
      )}

      {step === 2 && (
        <div className="grid grid-cols-2 gap-2">
          {TYPES.map((ty) => <button key={ty} onClick={() => setType(ty)} className={tile}>{t(TYPE_LABEL[ty].hi, TYPE_LABEL[ty].en)}</button>)}
        </div>
      )}

      {step === 3 && member && type && (
        <>
          <p className="mb-2 text-base text-muted">{t(TYPE_LABEL[type].hi, TYPE_LABEL[type].en)}</p>
          <NumberPad value={amount} onChange={setAmount} quick={type === "loan_disbursed" ? [5000, 10000, 20000] : [100, 250, 500]} />
          {type === "loan_disbursed" && !edit && (
            <label className="mt-3 flex items-center justify-between rounded-card border border-line bg-surface px-4 py-3">
              <span className="text-base font-medium">{t("कितने महीने?", "How many months?")}</span>
              <input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ""))} className="num w-20 rounded-control border border-line px-3 py-2 text-right text-lg font-bold" />
            </label>
          )}
          <Button
            disabled={!Number(amount)}
            onClick={() => onDone({ member_id: member.id, type, amount: Number(amount), months: type === "loan_disbursed" ? Number(months) || 12 : undefined })}
            className="mt-3 w-full"
          >
            <Check size={20} /> {t("ठीक है", "OK")}
          </Button>
          {edit && onRemove && (
            <Button variant="danger" onClick={() => (sure ? onRemove() : setSure(true))} className="mt-2 w-full">
              <Trash2 size={18} /> {sure ? t("पक्का? फिर दबाएँ", "Sure? Tap again") : t("हटाएँ", "Remove")}
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}
