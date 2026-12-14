"use client";

import { useState, useTransition } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/cn";
import { daysUntilCalendarDate, formatDay } from "@/lib/dates";
import { FLAG_SOON_DAYS } from "@/lib/application-flag";
import type { MessageKind } from "@/lib/message-draft";
import { rangePosition } from "@/lib/salary-range";

import { saveOffer } from "./actions";

/** The offer as the page has it (E30-7); dates as YYYY-MM-DD. */
export type OfferView = {
  salary: string;
  decideBy: string | null;
  startDate: string | null;
  holidays: string;
  office: string;
  /** Read from their offer email. */
  fromEmail: boolean;
};

const day = (iso: string) => new Date(`${iso}T00:00:00Z`);

/**
 * The Offer column (E30-7, design 4e): the salary in serif, where it falls
 * on the posted range, Starts, Holidays, Office and Decide by, editable,
 * and the three answers, each drafted on its click.
 */
export function OfferPanel({
  applicationId,
  offer,
  postedSalary,
  drafting,
  aiReady,
  onDraft,
  fitLine,
  onShowFit,
}: {
  applicationId: string;
  offer: OfferView | null;
  postedSalary: string;
  /** An answer is being drafted. */
  drafting: boolean;
  aiReady: boolean;
  onDraft: (kind: Exclude<MessageKind, "follow-up">) => void;
  fitLine: string;
  onShowFit: () => void;
}) {
  const [editing, setEditing] = useState(offer === null);
  const range = offer ? rangePosition(postedSalary, offer.salary) : null;
  const soon = offer?.decideBy ? daysUntilCalendarDate(day(offer.decideBy), new Date(), "UTC") <= FLAG_SOON_DAYS : false;
  const rows: [string, string, boolean?][] = offer
    ? [
        ["入职时间", offer.startDate ? formatDay(day(offer.startDate), "UTC") : ""],
        ["假期", offer.holidays],
        ["办公方式", offer.office],
        ["决定截止", offer.decideBy ? formatDay(day(offer.decideBy), "UTC") : "", soon],
      ]
    : [];

  return (
    <div className="flex flex-col gap-[18px]">
      <section aria-labelledby="the-offer" className="flex flex-col gap-3 rounded-card border border-line-card bg-card px-4 py-4">
        <p id="the-offer" className="flex items-center gap-2 text-[12.5px] text-muted">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-status-offer" />
          Offer{offer?.fromEmail && " · 从对方邮件中读取"}
        </p>
        {editing ? (
          <OfferForm applicationId={applicationId} offer={offer} onDone={() => setEditing(false)} />
        ) : (
          <>
            <p className="font-serif text-[36px] leading-none">{offer?.salary || "还没有薪资信息"}</p>
            {range && (
              <div className="flex flex-col gap-1">
                <div className="relative h-1.5 rounded-full bg-track" role="img" aria-label={`公布范围 ${postedSalary}；Offer 位于该范围的 ${Math.round(range.at * 100)}%`}>
                  <span className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary" style={{ left: `${range.at * 100}%` }} />
                </div>
                <p className="flex justify-between text-meta text-muted">
                  <span>公布薪资 {postedSalary}</span>
                </p>
              </div>
            )}
            <dl className="grid grid-cols-[88px_1fr] gap-x-3 gap-y-1.5 text-[13.5px]">
              {rows.map(([label, value, warn]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={cn(warn && "text-warning")}>{value || <span className="text-muted">未说明</span>}</dd>
                </div>
              ))}
            </dl>
            <button type="button" className="self-start text-[12.5px] text-link underline-offset-2 hover:underline" onClick={() => setEditing(true)}>
              编辑 Offer
            </button>
          </>
        )}
      </section>

      <div className="flex flex-col items-stretch gap-2" aria-busy={drafting || undefined}>
        <Button aria-disabled={drafting || !aiReady || undefined} onClick={() => !drafting && onDraft("accept")}>
          {drafting ? "正在起草…" : "起草接受回复"}
        </Button>
        <Button variant="secondary" aria-disabled={drafting || !aiReady || undefined} onClick={() => !drafting && onDraft("more")}>
          争取更高待遇
        </Button>
        <button
          type="button"
          aria-disabled={drafting || !aiReady || undefined}
          onClick={() => !drafting && onDraft("decline")}
          className="min-h-[34px] rounded-control px-3 text-sm font-medium text-danger hover:bg-hover hover:text-error-strong aria-disabled:cursor-not-allowed aria-disabled:opacity-60"
        >
          委婉拒绝
        </button>
        <p className="text-meta text-muted">每种都会先起草一份回复供你阅读。未经你确认，不会发送任何内容。</p>
      </div>

      <p className="border-t border-line pt-4 text-[13.5px]">
        {fitLine}
        {" · "}
        <button type="button" className="text-link underline-offset-2 hover:underline" onClick={onShowFit}>
          查看
        </button>
      </p>
    </div>
  );
}

/** The offer's details, by hand. */
function OfferForm({ applicationId, offer, onDone }: { applicationId: string; offer: OfferView | null; onDone: () => void }) {
  const [salary, setSalary] = useState(offer?.salary ?? "");
  const [startDate, setStartDate] = useState(offer?.startDate ?? "");
  const [decideBy, setDecideBy] = useState(offer?.decideBy ?? "");
  const [holidays, setHolidays] = useState(offer?.holidays ?? "");
  const [office, setOffice] = useState(offer?.office ?? "");
  const [saving, startSaving] = useTransition();
  const save = () =>
    startSaving(async () => {
      const result = toastResult(await saveOffer({ id: applicationId, salary, startDate: startDate || null, decideBy: decideBy || null, holidays, office }));
      if (result.ok) onDone();
    });
  return (
    <div role="group" aria-label="Offer 详情" className="flex flex-col gap-3">
      <Input label="薪资" value={salary} placeholder="例如：年薪 30 万元" onChange={(event) => setSalary(event.target.value)} />
      <Input label="入职时间" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
      <Input label="假期" value={holidays} placeholder="例如：27 天" onChange={(event) => setHolidays(event.target.value)} />
      <Input label="办公方式" value={office} placeholder="例如：混合办公，每周到岗 3 天" onChange={(event) => setOffice(event.target.value)} />
      <Input label="决定截止" type="date" value={decideBy} onChange={(event) => setDecideBy(event.target.value)} />
      <div className="flex gap-2">
        <Button size="sm" aria-disabled={saving || undefined} onClick={() => !saving && save()}>
          Save
        </Button>
        {offer && (
          <Button variant="text" size="sm" onClick={onDone}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
