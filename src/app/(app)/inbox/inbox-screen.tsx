"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { formatWhen, KIND_LABELS } from "@/components/email/conversation";
import { PageHeader } from "@/components/page-header";
import { toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { SelectControl } from "@/components/ui/select";
import { StatusDot } from "@/components/ui/status-dot";
import { checkInbox, dismissEmail, linkEmail } from "@/lib/google/actions";
import type { EmailView, Inbox } from "@/lib/google/inbox-data";

const card = "flex flex-col rounded-panel border border-line-card bg-card px-7 pt-[22px] pb-3";

/** The inbox (E15-3): what needs an answer, what needs a link, and what just happened. */
export function InboxScreen({
  inbox,
  connected,
  configured,
  lastSync,
  problem,
  aiReady,
  timeZone,
  applications,
}: {
  inbox: Inbox;
  /** Reading replies is on and allowed. */
  connected: boolean;
  /** The server has a Google client. */
  configured: boolean;
  lastSync: Date | null;
  problem: string | null;
  aiReady: boolean;
  timeZone?: string;
  /** For linking a mail by hand. */
  applications: { id: string; label: string }[];
}) {
  const router = useRouter();
  const [checking, startChecking] = useTransition();
  const check = () =>
    startChecking(async () => {
      toastResult(await checkInbox({}));
      router.refresh();
    });
  const empty = inbox.waiting.length + inbox.unmatched.length + inbox.updates.length === 0;

  return (
    <>
      <PageHeader
        title="收件箱"
        description={
          connected
            ? "来自 Gmail 的雇主回复，已关联到对应申请。打开一封即可查看对方的问题并起草答复。"
            : "在 设置 → Google 中连接 Gmail，雇主的回复就会显示在这里，并关联到对应申请。"
        }
        actions={
          connected ? (
            <>
              <span className={problem ? "text-meta text-error" : "text-meta text-muted"}>
                {problem ?? (lastSync ? `检查于 ${formatWhen(lastSync, timeZone)}` : "尚未检查")}
              </span>
              <Button variant="secondary" onClick={check} disabled={checking}>
                {checking ? "检查中…" : "立即检查"}
              </Button>
            </>
          ) : (
            <Link href="/settings?section=google" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
              {configured ? "连接 Gmail" : "设置 Google"}
            </Link>
          )
        }
      />
      <div className="flex max-w-[860px] flex-col gap-5 px-10 pb-[72px]">
        {connected && !aiReady && (
          // #358: said once for the page, not only when a mail is opened.
          <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-pretty text-warning">
            邮件尚未读取：没有 AI 提供商时，回复会关联到申请，但不会说明对方问了什么，也不会起草答复。{" "}
            <Link href="/settings?section=ai" className="font-medium text-warning underline underline-offset-2">
              在 设置 → AI 提供商 中选择
            </Link>
          </p>
        )}
        {empty ? (
          <p className={`${card} py-6! text-sm text-muted`}>{connected ? "暂时没有内容。申请的回复会显示在这里。" : "这里还没有内容。"}</p>
        ) : (
          <>
            <Section title="需要答复" count={inbox.waiting.length} empty="全部答复完毕，很好。">
              {inbox.waiting.map((email) => (
                <Row key={email.id} email={email} timeZone={timeZone} />
              ))}
            </Section>
            {inbox.unmatched.length > 0 && (
              <Section title="需要确认" count={inbox.unmatched.length} hint="无法判断这些邮件属于哪份申请。">
                {inbox.unmatched.map((email) => (
                  <Unmatched key={email.id} email={email} timeZone={timeZone} applications={applications} />
                ))}
              </Section>
            )}
            {inbox.updates.length > 0 && (
              <Section title="动态" count={inbox.updates.length}>
                {inbox.updates.map((email) => (
                  <Row key={email.id} email={email} timeZone={timeZone} quiet />
                ))}
              </Section>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Section({ title, count, hint, empty, children }: { title: string; count: number; hint?: string; empty?: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={card}>
      <div className="flex items-baseline justify-between gap-3 pb-3">
        <h2 className="text-[15px] font-medium">{title}</h2>
        <span className="text-meta text-muted">{count}</span>
      </div>
      {hint && <p className="-mt-1.5 pb-3 text-meta text-muted">{hint}</p>}
      {count === 0 && empty ? <p className="border-t border-line py-5 text-sm text-muted">{empty}</p> : <ul>{children}</ul>}
    </section>
  );
}

/** A reply linked to its application; opens the application's Conversation tab. */
function Row({ email, timeZone, quiet }: { email: EmailView; timeZone?: string; quiet?: boolean }) {
  const application = email.application!;
  return (
    <li className="-mx-2.5 border-t border-line">
      <Link href={`/applications/${application.id}?tab=conversation`} className="flex items-start gap-3 rounded-control px-2.5 py-[13px] text-ink hover:bg-hover">
        <StatusDot status={application.status} className="mt-1.5" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-baseline gap-x-2 text-field font-medium">
            {[application.company, application.role].filter(Boolean).join(", ")}
            <span className="text-meta font-normal text-muted">· {email.fromName || email.fromAddress}</span>
          </span>
          <span className="text-meta leading-[1.45] text-muted">{email.summary || email.subject}</span>
        </span>
        <span className="mt-px flex flex-none flex-col items-end gap-0.5 text-meta text-muted">
          <span>{formatWhen(email.sentAt, timeZone)}</span>
          {email.kind && <span className={quiet ? "" : "text-ink"}>{KIND_LABELS[email.kind]}</span>}
        </span>
      </Link>
    </li>
  );
}

/** Mail that isn't linked: pick its application, or hide it. */
function Unmatched({ email, timeZone, applications }: { email: EmailView; timeZone?: string; applications: { id: string; label: string }[] }) {
  const router = useRouter();
  const [choice, setChoice] = useState("");
  const [pending, startTransition] = useTransition();
  const run = (work: () => Promise<{ ok: boolean }>) =>
    startTransition(async () => {
      if ((await work()).ok) router.refresh();
    });
  return (
    <li className="-mx-2.5 flex flex-col gap-2.5 border-t border-line px-2.5 py-[13px]">
      <div className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="text-field font-medium">{email.fromName || email.fromAddress}</span>
          <span className="truncate text-meta text-muted">{email.subject || email.body.slice(0, 120)}</span>
        </span>
        <span className="flex-none text-meta text-muted">{formatWhen(email.sentAt, timeZone)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <SelectControl
          compact
          aria-label="关联到申请"
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
          wrapperClassName="max-w-[320px] flex-1"
          className="h-[30px] w-full min-w-0 rounded-control border border-line-input bg-input text-control"
        >
          <option value="">选择申请…</option>
          {applications.map((application) => (
            <option key={application.id} value={application.id}>
              {application.label}
            </option>
          ))}
        </SelectControl>
        <Button size="sm" variant="secondary" disabled={!choice || pending} onClick={() => run(async () => toastResult(await linkEmail({ emailId: email.id, applicationId: choice })))}>
          关联
        </Button>
        <Button size="sm" variant="text" className="ml-auto" disabled={pending} onClick={() => run(async () => toastResult(await dismissEmail({ emailId: email.id })))}>
          与求职无关
        </Button>
      </div>
    </li>
  );
}
