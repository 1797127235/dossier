"use client";

import { Bot } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";

import { FilterChip, FilterChips, listingList, listingPreview, ListingRow, listingScreen, listingSplit, ListingTabs, PreviewBody, PreviewCard, PreviewFacts, PreviewHeader, PreviewReasons, RowTag, SourceBar } from "@/components/listing";
import { PageHeader } from "@/components/page-header";
import { ScoreRing } from "@/components/score-ring";
import { FitEstimateBadge, FitEstimateDetails } from "@/components/fit-estimate";
import { linksAttribution, SourceAttribution } from "@/components/source-attribution";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useJob } from "@/hooks/use-job";
import { AGENT_MAX_SOURCE_REQUESTS_PER_DAY } from "@/lib/agent/limits";
import type { AgentCandidateView, AgentView } from "@/lib/agent/view";
import { coversLine, fitWords, withoutPoints } from "@/lib/posting-coverage";

import { approveAgentDraft, dismissAgentCandidate, prepareAgentDraft, restoreAgentCandidate, runAgentNow } from "./actions";
import { AGENT_TABS, type AgentTab } from "./tabs";

type ScanResult = { message: string };

/** The tabs (E32-5, PL3): drafts waiting, what it scored that passes the cut-off, and what it left out, with why. */
const TAB_LABELS: Record<AgentTab, string> = { drafts: "待审草稿", finds: "最佳发现", skipped: "已跳过" };

const SETTINGS: Record<NonNullable<AgentView["setupSection"]>, { href: string; label: string }> = {
  agent: { href: "/settings?section=agent", label: "设置 → 求职代理" },
  ai: { href: "/settings?section=ai", label: "设置 → AI 提供商" },
  jobs: { href: "/settings?section=jobs", label: "设置 → 职位搜索" },
  scoring: { href: "/settings?section=scoring", label: "设置 → 评分" },
};

/**
 * The Agent screen (E16-6, E32-5) on the list pattern: its searches and runs
 * in the source bar, tabs for its drafts, its best finds and what it
 * skipped, the list and a preview. Nothing here sends anything.
 */
export function AgentScreen({ view, tab = "drafts" }: { view: AgentView; tab?: AgentTab }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [runJobId, setRunJobId] = useState(view.runJobId);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<AgentCandidateView | null>(null);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const run = useJob<ScanResult>(runJobId, 0, (job) => {
    if (job.status !== "DONE" && job.status !== "FAILED") return;
    setRunJobId(null);
    toast(job.status === "DONE" ? (job.result?.message ?? "运行完成。") : (job.error ?? "运行没有完成。"));
    router.refresh();
  });
  const running = Boolean(runJobId) && (!run || run.status === "QUEUED" || run.status === "RUNNING");

  const runNow = () =>
    startTransition(async () => {
      const result = toastResult(await runAgentNow({}));
      if (result.ok) setRunJobId(result.data.jobId);
    });

  const hide = (id: string, gone: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (gone) next.add(id);
      else next.delete(id);
      return next;
    });

  const dismiss = (candidate: AgentCandidateView) =>
    startTransition(async () => {
      hide(candidate.id, true);
      const result = await dismissAgentCandidate({ candidateId: candidate.id });
      if (!result.ok) {
        hide(candidate.id, false);
        return toast(result.error);
      }
      const undo = result.data.undo;
      if (!undo) return toast("已忽略，草稿一并删除，不会恢复。");
      toast("已忽略，不会恢复。", {
        action: {
          label: "撤销",
          onClick: () =>
            void restoreAgentCandidate({ ...undo, reasons: stringList(undo.reasons), redFlags: stringList(undo.redFlags) }).then((restored) => {
              if (!toastResult(restored).ok) return;
              hide(candidate.id, false);
              router.refresh();
            }),
        },
      });
      router.refresh();
    });

  const prepare = (candidate: AgentCandidateView) =>
    startTransition(async () => {
      const result = toastResult(await prepareAgentDraft({ candidateId: candidate.id }));
      if (!result.ok) return;
      if (result.data.applicationId) return router.push(`/applications/${result.data.applicationId}`);
      toast("正在准备草稿，完成后会显示在“待审草稿”下。");
      router.refresh();
    });

  const approve = (candidate: AgentCandidateView) =>
    startTransition(async () => {
      if (toastResult(await approveAgentDraft({ candidateId: candidate.id })).ok) router.refresh();
    });

  const lists: Record<AgentTab, AgentCandidateView[]> = { drafts: view.drafts, finds: view.finds, skipped: view.skipped };
  const names = [...new Set([...view.drafts, ...view.finds, ...view.skipped].flatMap((candidate) => candidate.searches.map((entry) => entry.searchName)))];
  const shown = lists[tab].filter((candidate) => !hidden.has(candidate.id) && (!search || candidate.searches.some((entry) => entry.searchName === search)));
  const selected = shown.find((candidate) => candidate.id === selectedId) ?? shown[0] ?? null;
  const enabled = view.searches.filter((entry) => entry.enabled);
  const left = view.budget.map((portal) => Math.max(0, AGENT_MAX_SOURCE_REQUESTS_PER_DAY - portal.used));

  return (
    <div className={listingScreen}>
      <PageHeader
        title="求职代理"
        description="它每天用你保存的搜索条件查找职位，将新职位与你的档案评分并保留最佳结果。草稿会在这里等待你审核。不会自动发送任何内容。"
        actions={
          <Link href="/settings?section=agent" className="text-[13px] text-muted hover:text-ink">
            代理设置
          </Link>
        }
      />
      <div className="flex flex-col gap-3 px-10 pb-4">
        <Notices view={view} />
        <SourceBar
          label="代理"
          icon={<Bot size={16} />}
          chips={[...enabled.map((entry) => entry.name), view.nextRun ? `下次运行 ${view.nextRun}` : "已关闭"]}
          note={
            running ? (
              <span role="status">{run?.step ?? "正在开始运行…"}</span>
            ) : (
              [view.lastRun ? `运行于 ${view.lastRun.at}` : "尚未运行", left.length > 0 ? `今天还剩 ${Math.min(...left)} / ${AGENT_MAX_SOURCE_REQUESTS_PER_DAY} 次请求` : ""].filter(Boolean).join(" · ")
            )
          }
          actions={
            <>
              <Link href="/settings?section=agent" className={buttonClassName("secondary", "sm")}>
                搜索条件
              </Link>
              <Button size="sm" aria-disabled={running || pending || undefined} onClick={() => !running && !pending && runNow()}>
                {running ? "运行中…" : "全部立即运行"}
              </Button>
            </>
          }
        />
        {view.lastRun?.message && !running && <p className="text-meta text-muted">上次运行：{view.lastRun.message}</p>}
        <details className="text-meta text-muted">
          <summary className="cursor-pointer hover:text-ink">运行、搜索与限制</summary>
          <div className="mt-3 flex max-w-[860px] flex-col gap-4">
            <dl className="rounded-card border border-line-card bg-card px-5 py-1">
              <Fact label="代理">{view.enabled ? "已启用" : "已关闭"}</Fact>
              <Fact label="已启用的搜索">
                {enabled.length} of {view.searches.length}
              </Fact>
              <Fact label="上次运行">{view.lastRun ? view.lastRun.at : "尚未运行"}</Fact>
              <Fact label="下次运行">{view.nextRun ?? "已关闭"}</Fact>
              <Fact label="24 小时内剩余请求">
                {view.budget.length > 0
                  ? view.budget.map((portal) => `${portal.name}：剩余 ${Math.max(0, AGENT_MAX_SOURCE_REQUESTS_PER_DAY - portal.used)} / ${AGENT_MAX_SOURCE_REQUESTS_PER_DAY}`).join(" · ")
                  : "代理没有可查询的门户"}
              </Fact>
              <Fact label="整批配额可用时间">
                {view.nextEligibility} ({view.timeZone})
              </Fact>
            </dl>
            <section aria-label="定期搜索" className="flex flex-col gap-3">
              {view.searches.length === 0 ? <p className="text-meta text-muted">还没有保存的搜索。</p> : <ol className="flex flex-col gap-3">
                {view.searches.map((search) => {
                  const last = view.searchHistory.find((result) => result.searchId === search.id);
                  return <li key={search.id} className="border-t border-line pt-3 text-sm">
                    <p className="break-words font-medium">{search.name} · {search.enabled ? "已启用" : "已停用"}</p>
                    <p className="text-meta text-muted break-words">{search.query.keywords}{search.query.place ? ` · ${search.query.place}` : ""} · {search.query.country.toUpperCase() || "未选择国家"}</p>
                    <p className="text-meta text-muted">{last ? `${last.error ? "上次来源请求失败" : "上次来源请求完成"}：${last.at} · 找到 ${last.found} 个 · 代理新增 ${last.fresh} 个` : "尚未运行（没有保留结果）。"}</p>
                    {last && <p className="text-xs text-muted">{last.batchMessage ? `批量结果：${last.batchMessage}` : "批量任务待处理或仍在进行，发现数量可能不完整。"}</p>}
                    {last?.searchName !== undefined && last.searchName !== search.name && <p className="text-xs text-muted">以“{last.searchName}”运行</p>}
                    {last?.error && <p className="text-meta text-error">{last.error}</p>}
                  </li>;
                })}
              </ol>}
              {view.searchResults.length > 0 && <div className="border-t border-line pt-3">
                <h3 className="text-field font-medium">上次批量发现结果</h3>
                <ul className="mt-2 flex flex-col gap-2 text-meta text-muted">{view.searchResults.map((result) => <li key={result.searchId} className="break-words">
                  {result.searchName}{!view.searches.some((search) => search.id === result.searchId) ? "（已删除的搜索）" : ""}：找到 {result.found} 个 · 代理新增 {result.fresh} 个{result.error ? ` · ${result.error}` : " · 所有门户均已响应"}
                </li>)}</ul>
              </div>}
              <p className="text-meta text-muted">各搜索的“找到”数量可能重叠，不要把它们相加当作唯一职位数。“代理新增”按每次搜索单独计数，发生在共享批次去重和评分之前。候选职位会保留发现时的搜索名称，即使之后重命名或删除搜索。</p>
              <p className="text-meta text-muted">每个启用的搜索都会向所有已开启、覆盖其国家的门户请求第一页；从不请求 Bundesagentur für Arbeit。每个门户在滚动 24 小时内最多接受 {AGENT_MAX_SOURCE_REQUESTS_PER_DAY} 次请求（含失败尝试），且不超出其自身计划。运行会等到整批请求都可用；手动运行还需距上次运行至少一小时。每次运行在所有搜索间共享 {view.maxScores} 次 AI 评分{view.autoDraft ? `和 ${view.maxDrafts} 份自动草稿` : "；自动草稿已关闭"}；未评分的职位会留在“职位”中显示为未评分。</p>
            </section>
          </div>
        </details>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b border-line px-10">
        <ListingTabs
          label="发现结果"
          current={tab}
          tabs={AGENT_TABS.map((key) => ({ key, label: TAB_LABELS[key], count: lists[key].filter((candidate) => !hidden.has(candidate.id)).length, href: key === "drafts" ? "/agent" : `/agent?tab=${key}` }))}
        />
        {names.length > 1 && (
          <div className="pb-2">
            <FilterChips>
              <FilterChip label="搜索" value={search} options={[{ value: "", label: "全部" }, ...names.map((name) => ({ value: name, label: name }))]} onChange={setSearch} />
            </FilterChips>
          </div>
        )}
      </div>

      <div className={listingSplit}>
        <div className={listingList}>
          {shown.length === 0 ? (
            <p className="mx-5 my-4 rounded-card border border-line-card bg-card px-5 py-4 text-sm text-muted">
              {tab === "drafts"
                ? view.autoDraft
                  ? "还没有草稿。运行后，最佳新职位会在这里生成草稿。"
                  : "还没有草稿。可以从“最佳发现”中准备一份，或在 设置 → 求职代理 中让代理自动准备。"
                : tab === "finds"
                  ? "暂时没有内容。运行后，覆盖足够多要求的职位会显示在这里，最佳匹配优先。"
                  : "还没有被跳过的职位。"}
            </p>
          ) : (
            <>
              <p className="px-5 pt-3 pb-1 text-meta text-muted">
                {tab === "finds" && coversLine(view.covers) ? `每个职位${coversLine(view.covers)}，最佳匹配优先` : tab === "skipped" ? "最新优先，并注明原因" : "最佳匹配优先"}
              </p>
              <ul aria-label={TAB_LABELS[tab]} className="flex flex-col border-t border-line">
                {shown.map((candidate) => (
                  <li key={candidate.id}>
                    <ListingRow
                      selected={candidate.id === selected?.id}
                      onClick={() => setSelectedId(candidate.id)}
                      lead={
                        candidate.coverage.total > 0 ? (
                          // The fit estimate under it (#530), when the engine added the score up.
                          <span className="flex flex-col items-center gap-1">
                            <ScoreRing hit={candidate.coverage.hit} total={candidate.coverage.total} />
                            {candidate.estimate && <FitEstimateBadge score={candidate.estimate.score} />}
                          </span>
                        ) : (
                          <span aria-hidden="true" className="block h-7 w-11 rounded-full border border-dashed border-line-strong" />
                        )
                      }
                      title={candidate.title}
                      tag={tab === "drafts" ? <RowTag tone="success">草稿</RowTag> : undefined}
                      sub={[candidate.company, candidate.facts].filter(Boolean).join(" · ")}
                      meta={
                        tab === "skipped"
                          ? candidate.why
                          : [candidate.searches.length > 0 ? `由 ${candidate.searches.map((entry) => entry.searchName).join("、")} 发现` : "", tab === "drafts" ? "简历和求职信已就绪" : candidate.origin]
                              .filter(Boolean)
                              .join(" · ")
                      }
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {selected && (
          <AgentPreview
            key={selected.id}
            candidate={selected}
            tab={tab}
            busy={pending}
            onPrepare={() => prepare(selected)}
            onApprove={() => approve(selected)}
            onDismiss={() => (tab === "drafts" ? setConfirming(selected) : dismiss(selected))}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirming !== null}
        onOpenChange={(open) => !open && setConfirming(null)}
        title="忽略这份草稿？"
        description="它的简历、求职信和对话会被删除，该职位也不会再出现。"
        confirmLabel="忽略草稿"
        onConfirm={() => {
          if (confirming) dismiss(confirming);
          setConfirming(null);
        }}
      />
    </div>
  );
}

/** The selected one: its actions, how it fits, the facts, and the posting. */
function AgentPreview({
  candidate,
  tab,
  busy,
  onPrepare,
  onApprove,
  onDismiss,
}: {
  candidate: AgentCandidateView;
  tab: AgentTab;
  busy: boolean;
  onPrepare: () => void;
  onApprove: () => void;
  onDismiss: () => void;
}) {
  const headingId = useId();
  // With the estimate shown, what capped it is said there, with the number (#530).
  const capped = candidate.estimate?.breakdown.cap?.reason;
  const reasons = [
    ...candidate.reasons.map((text) => ({ text: withoutPoints(text), good: true })),
    ...candidate.redFlags.filter((text) => !capped || withoutPoints(text) !== capped).map((text) => ({ text: withoutPoints(text), good: false })),
  ];
  const kicker = tab === "drafts" ? `草稿已就绪 · ${candidate.origin}` : tab === "finds" ? `最佳发现 · ${candidate.origin}` : (candidate.why ?? candidate.origin);
  return (
    <section
      aria-labelledby={headingId}
      className={listingPreview}
    >
      <PreviewHeader
        id={headingId}
        kicker={kicker}
        title={candidate.title}
        sub={[candidate.company, candidate.facts].filter(Boolean).join(" · ")}
        actions={
          <>
            {tab === "drafts" && candidate.applicationId && (
              <>
                <Link href={`/applications/${candidate.applicationId}`} className={buttonClassName("primary", "sm")}>
                  审核草稿 <span aria-hidden="true">→</span>
                </Link>
                <Button variant="secondary" size="sm" aria-disabled={busy || undefined} onClick={() => !busy && onApprove()}>
                  批准
                </Button>
              </>
            )}
            {tab === "finds" && (
              <Button size="sm" aria-disabled={busy || candidate.draftJobId !== null || undefined} onClick={() => !busy && !candidate.draftJobId && onPrepare()}>
                {candidate.draftJobId ? "正在准备草稿…" : "准备草稿"}
              </Button>
            )}
            {candidate.url && (
              <a href={candidate.url} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
                打开职位<span aria-hidden>↗</span>
                <span className="sr-only"> （在新标签页打开）</span>
              </a>
            )}
          </>
        }
        quiet={
          <Button variant="text" size="sm" onClick={onDismiss}>
            {tab === "drafts" ? "连同草稿一起忽略" : "忽略"}
          </Button>
        }
      />
      {candidate.error && (
        <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
          上次准备草稿失败：{candidate.error}
        </p>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PreviewCard label="匹配情况">
          <div className="flex items-center gap-3.5">
            <ScoreRing hit={candidate.coverage.hit} total={candidate.coverage.total} size="lg" />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-[15px] font-medium text-ink">{candidate.coverage.total === 0 && tab === "skipped" ? "未评分" : fitWords(candidate.coverage)}</p>
              <p className="text-meta text-muted">{candidate.coverage.total > 0 ? `已覆盖 ${candidate.coverage.hit} / ${candidate.coverage.total} 项要求` : "未统计要求"}</p>
            </div>
          </div>
          {candidate.estimate && <FitEstimateDetails estimate={candidate.estimate} />}
          {reasons.length > 0 && <PreviewReasons reasons={reasons} />}
        </PreviewCard>
        <PreviewCard label="信息">
          <PreviewFacts
            facts={[
              { label: "草稿", value: tab === "drafts" ? "简历和求职信，等待审核" : "", tone: "success" as const },
              { label: "发现者", value: candidate.searches.map((entry) => `${entry.searchName}${entry.searchId === null ? "（已删除的搜索）" : ""}`).join(", ") },
              { label: "来源", value: candidate.origin },
              { label: "是否发送？", value: "否。代理从不发送" },
            ].filter((fact) => fact.value)}
          />
          {/* As the source's terms ask (E14-2); the origin names the others. */}
          {linksAttribution(candidate.source) && <SourceAttribution source={candidate.source} url={candidate.url} className="self-start" />}
        </PreviewCard>
      </div>
      {candidate.description && (
        <div role="region" aria-label="职位原文" className="border-t border-line pt-5">
          <PreviewBody>{candidate.description}</PreviewBody>
        </div>
      )}
    </section>
  );
}

const stringList = (value: unknown): string[] | null => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : null);

/** Why the agent isn't running, and where to fix it. */
function Notices({ view }: { view: AgentView }) {
  const note = (children: ReactNode) => (
    <p role="note" className="rounded-card bg-warning-surface px-4 py-3 text-meta text-warning">
      {children}
    </p>
  );
  if (!view.enabled) {
    return note(
      <>
        求职代理已关闭。{" "}
        <Link href={SETTINGS.agent.href} className="font-medium text-warning underline underline-offset-2">
          在 设置 → 求职代理 中开启
        </Link>
        {view.drafts.length + view.waiting > 0 && "。它之前发现的内容仍在这里，也保留在“职位”中。"}
      </>,
    );
  }
  if (view.setupProblem && view.setupSection) {
    return note(
      <>
        {view.setupProblem.replace(/ in Settings → [^.]+ first\.$/, ".")}{" "}
        <Link href={SETTINGS[view.setupSection].href} className="font-medium text-warning underline underline-offset-2">
          前往{SETTINGS[view.setupSection].label}
        </Link>
      </>,
    );
  }
  if (view.limitReached) return note(`整批请求需要的来源配额超过当前可用量。下次可用时间为 ${view.nextEligibility}（${view.timeZone}）。`);
  return null;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-t border-line py-3.5 text-sm first:border-t-0 sm:flex-row sm:justify-between sm:gap-4">
      <dt className="text-muted">{label}</dt>
      <dd className="sm:text-right">{children}</dd>
    </div>
  );
}
