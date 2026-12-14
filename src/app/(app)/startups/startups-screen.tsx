"use client";

import { Rocket } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type FormEvent } from "react";

import { FilterChip, FilterChips, listingList, listingPreview, ListingRow, listingScreen, listingSplit, ListingTabs, PreviewBody, PreviewCard, PreviewFacts, PreviewHeader, PreviewReasons, RowTag, SourceBar } from "@/components/listing";
import { PageHeader } from "@/components/page-header";
import { ScoreMenu } from "@/components/score-menu";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { useJob } from "@/hooks/use-job";
import { formatDateTime } from "@/lib/dates";
import { postedAgo } from "@/lib/job-search/search";
import {
  STARTUP_SOURCE_INFO,
  STARTUP_SOURCES,
  STARTUP_VIEW_LABELS,
  STARTUP_VIEWS,
  startupFilterHref,
  type StartupEmail,
  type StartupFilter,
  type StartupsRefresh,
  type StartupStatusName,
  type StartupView,
  type StartupViewName,
} from "@/lib/startups/types";

import { lookUpStartupAddresses, refreshStartupsNow, removeStartupForGood, saveStartupNotes, setStartupStatus, startScoringStartup } from "./actions";

export type StartupsScreenProps = {
  filter: StartupFilter;
  list: { startups: StartupView[]; total: number; counts: Record<StartupViewName, number> };
  lastRefresh: StartupsRefresh | null;
  refreshJobId: string | null;
  /** The profile's city and country, for the place filter; "" when not set. */
  city: string;
  country: string;
  /** The profile's headline, for the subject of an email from the user's own mail. */
  headline: string;
  /** Whether an AI provider is set up, so "Start application" can write one. */
  aiReady: boolean;
  today: string;
  /** Each profile's name by its id when there are several (E24-6), to say which one a startup fits best; empty with one. */
  profileNames?: Record<string, string>;
};

/**
 * The Startups screen (#222, E32-4): startups that are hiring, from YC
 * startups' job posts and Hacker News' "Who is hiring?", ranked against the
 * profile, on the list pattern: where they come from, tabs for where they
 * stand (PL1), filters as chips, the list and a preview. Rows have no ring:
 * the startup's own score only sorts them (U1). Dossier sends nothing: the
 * user writes to each one.
 */
export function StartupsScreen({ filter, list, lastRefresh, refreshJobId, city, country, headline, aiReady, today, profileNames = {} }: StartupsScreenProps) {
  const router = useRouter();
  const [jobId, setJobId] = useState(refreshJobId);
  const [starting, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState(list.startups[0]?.id ?? null);
  const selected = list.startups.find((startup) => startup.id === selectedId) ?? list.startups[0] ?? null;

  const job = useJob<StartupsRefresh>(jobId, 0, (update) => {
    if (update.status !== "DONE" && update.status !== "FAILED") return;
    setJobId(null);
    if (update.status === "FAILED") return toast(update.error ?? "刷新没有完成，请重试。");
    const added = update.result?.added ?? 0;
    toast(added > 0 ? `发现 ${added} 家新创业公司。` : "这次没有新的创业公司。");
    router.refresh();
  });
  const refreshing = Boolean(jobId) && (!job || job.status === "QUEUED" || job.status === "RUNNING");

  const refresh = () =>
    startTransition(async () => {
      const result = toastResult(await refreshStartupsNow({}));
      if (result.ok) setJobId(result.data.jobId);
    });

  const go = (change: Partial<StartupFilter>) => router.replace(startupFilterHref({ ...filter, ...change }), { scroll: false });
  const failed = lastRefresh?.sources.filter((source) => source.error) ?? [];

  return (
    <div className={listingScreen}>
      <PageHeader
        title="创业公司"
        description={`正在招聘的创业公司 ${country ? `位于${country}，或可从当地远程` : "位于你所在地区，或可远程"}：来自 YC 创业公司的职位帖和 Hacker News 的“谁在招聘？”。你需要自己逐一联系。`}
      />
      <div className="flex flex-col gap-3 px-10 pb-4">
        <SourceBar
          label="来源"
          icon={<Rocket size={16} />}
          chips={["YC 职位帖", "HN“谁在招聘？”", city || country ? `${city || country} 或远程` : "任何地点"]}
          note={
            refreshing ? (
              <span role="status">{job?.step ?? "正在开始…"} 这需要一两分钟。</span>
            ) : lastRefresh ? (
              `刷新于 ${formatDateTime(new Date(lastRefresh.at), undefined, new Date(today))} · 会遵循 robots.txt，礼貌读取对方网站`
            ) : (
              "尚未刷新"
            )
          }
          actions={
            <Button size="sm" aria-disabled={refreshing || starting || undefined} onClick={() => !refreshing && !starting && refresh()}>
              {refreshing ? "刷新中…" : "刷新"}
            </Button>
          }
        />
        {failed.length > 0 && !refreshing && (
          <p role="note" className="rounded-card bg-warning-surface px-4 py-2.5 text-meta text-warning">
            {failed.map((source) => source.error).join("；")}。{failed.length < (lastRefresh?.sources.length ?? 0) ? "另一个来源成功了。" : ""}下次刷新会再试。
          </p>
        )}
        {!lastRefresh && !refreshing && (
          <div role="note" className="flex max-w-[760px] flex-col gap-2 text-sm text-pretty text-muted">
            <p>
              按 <strong className="text-ink">刷新</strong> 查找创业公司。Dossier 会读取 YC 创业公司的职位帖和 Hacker News 本月的“谁在招聘？”帖，保留在你所在地区或可远程招聘的公司，并遵循 robots.txt，在最佳匹配公司的网站上查找他们公布的申请地址。
            </p>
            <p>之后在你使用此页面期间每天刷新一次。不会向任何人发送任何内容：联系谁由你决定。</p>
          </div>
        )}
      </div>

      {lastRefresh && (
        <>
          <div className="flex flex-col gap-2 border-b border-line px-10">
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <ListingTabs
                label="当前状态"
                current={filter.view}
                tabs={STARTUP_VIEWS.map((view) => ({ key: view, label: STARTUP_VIEW_LABELS[view], count: list.counts[view], href: startupFilterHref({ ...filter, view }) }))}
              />
              <div className="flex flex-wrap items-center gap-3 pb-2">
                <FilterChips>
                  <SearchChip value={filter.q} onChange={(q) => go({ q })} />
                  <FilterChip
                    label="来源"
                    value={filter.source}
                    options={[{ value: "" as const, label: "不限" }, ...STARTUP_SOURCES.map((source) => ({ value: source, label: STARTUP_SOURCE_INFO[source].name }))]}
                    onChange={(source) => go({ source })}
                  />
                  <FilterChip
                    label="地点"
                    value={filter.place}
                    options={[
                      { value: "any" as const, label: "任何地点" },
                      ...(city ? [{ value: "city" as const, label: city }] : []),
                      ...(country ? [{ value: "country" as const, label: country }] : []),
                      { value: "remote" as const, label: country ? `远程，接受${country}` : "远程" },
                    ]}
                    onChange={(place) => go({ place })}
                  />
                  <FilterChip
                    label="申请地址"
                    value={filter.withEmail ? "yes" : "any"}
                    options={[
                      { value: "any", label: "不限" },
                      { value: "yes", label: "有可联系的地址" },
                    ]}
                    onChange={(value) => go({ withEmail: value === "yes" })}
                  />
                </FilterChips>
                <FilterChip
                  label="排序"
                  value={filter.sort}
                  options={[
                    { value: "match", label: "最佳匹配" },
                    { value: "newest", label: "最新" },
                  ]}
                  onChange={(sort) => go({ sort })}
                />
              </div>
            </div>
          </div>

          <div className={listingSplit}>
            <div className={listingList}>
              {list.startups.length === 0 ? (
                <Empty filter={filter} />
              ) : (
                <>
                  <p className="px-5 pt-3 pb-1 text-meta text-muted">
                    {list.total > list.startups.length ? `共 ${list.total} 家，显示最佳 ${list.startups.length} 家` : `${list.total} 家创业公司`}
                    {filter.sort === "match" ? "，最佳匹配优先" : "，最新优先"}
                  </p>
                  <ul aria-label="创业公司" className="flex flex-col border-t border-line">
                    {list.startups.map((startup) => (
                      <li key={startup.id}>
                        <ListingRow
                          selected={startup.id === selected?.id}
                          dimmed={startup.status === "DISMISSED"}
                          onClick={() => setSelectedId(startup.id)}
                          title={startup.roles[0] || startup.company}
                          tag={<StatusTag startup={startup} />}
                          sub={[startup.roles[0] ? startup.company : "", startup.stage, startup.location || (startup.remote ? "远程" : "")].filter(Boolean).join(" · ")}
                          // Its match reasons as one short line, and where it hires from (E32-4).
                          meta={[...startup.reasons.filter((reason) => reason.good).slice(0, 2).map((reason) => reason.text), startup.hiresFrom ?? ""].filter(Boolean).join(" · ")}
                        />
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
            {selected && (
              <StartupPreview
                // Status, addresses and notes change it: start over when they do.
                key={`${selected.id}:${selected.status}:${selected.emails.length}:${selected.aiScored}:${selected.score}`}
                startup={selected}
                profiles={Object.entries(profileNames).map(([id, name]) => ({ id, name }))}
                headline={headline}
                aiReady={aiReady}
                today={today}
                profileName={selected.profileId ? profileNames[selected.profileId] : undefined}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** The free-text search, as a chip that holds a field. */
function SearchChip({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [q, setQ] = useState(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onChange(q.trim());
  };
  return (
    <form role="search" aria-label="筛选创业公司" onSubmit={submit} className="inline-flex">
      <input
        aria-label="搜索"
        value={q}
        placeholder="搜索：Android、金融科技…"
        onChange={(event) => setQ(event.target.value)}
        onBlur={() => q.trim() !== value && onChange(q.trim())}
        className="w-[190px] rounded-full border border-line-control bg-transparent px-3 py-1 text-[13px] text-ink placeholder:text-muted"
      />
    </form>
  );
}

function StatusTag({ startup }: { startup: StartupView }) {
  const label = startup.status === "CONTACTED" || startup.applicationId ? "已投递" : startup.status === "SAVED" ? "已收藏" : startup.status === "NEW" ? "新" : startup.status === "DISMISSED" ? "已忽略" : "";
  return label ? <RowTag>{label}</RowTag> : null;
}

function Empty({ filter }: { filter: StartupFilter }) {
  const filtered = filter.q || filter.place !== "any" || filter.source || filter.withEmail;
  return (
    <p className="mx-5 my-4 rounded-panel border border-dashed border-line-strong px-7 py-10 text-center text-sm text-muted">
      {filtered ? "没有符合这些筛选条件的公司。试试减少条件。" : filter.view === "NEW" ? "暂时没有新公司。下次刷新可能会有。" : "这里还没有内容。"}
    </p>
  );
}

const mailto = (email: string, company: string, headline: string) =>
  `mailto:${email}?subject=${encodeURIComponent(headline ? `${headline}，有意加入 ${company}` : `有意加入 ${company}`)}`;

/** The selected startup: what it does and why it fits, how to write to it, and the post. */
function StartupPreview({
  startup: initial,
  profiles,
  headline,
  aiReady,
  today,
  profileName,
}: {
  startup: StartupView;
  /** Every profile, when there are several, for Score's menu (#524). */
  profiles: readonly { id: string; name: string }[];
  headline: string;
  aiReady: boolean;
  today: string;
  /** The profile it fits best, when there are several. */
  profileName?: string;
}) {
  const router = useRouter();
  const headingId = useId();
  const [startup, setStartup] = useState(initial);
  const [busy, setBusy] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  // Score (#524): the job under way, "" while it's being started.
  const [scoreJob, setScoreJob] = useState<string | null>(null);
  const scoring = useJob<{ score: number }>(scoreJob || null, 0, (job) => {
    if (job.status !== "DONE" && job.status !== "FAILED") return;
    setScoreJob(null);
    if (job.status === "DONE") router.refresh();
    else toast(job.error ?? "无法为这家创业公司评分，请重试。");
  });
  const info = STARTUP_SOURCE_INFO[startup.source];
  const posted = postedAgo(startup.postedAt, new Date(today));
  const blocked = Boolean(startup.noApplicationsFrom);
  const applied = startup.status === "CONTACTED" || startup.applicationId !== null;
  const page = startup.website || startup.links[0]?.url || "";

  const move = async (status: StartupStatusName, message: string) => {
    if (busy) return;
    setBusy(status);
    const before = startup.status;
    const result = toastResult(await setStartupStatus({ id: startup.id, status }));
    setBusy(null);
    if (!result.ok) return;
    toast(message, {
      action: {
        label: "撤销",
        onClick: () => void setStartupStatus({ id: startup.id, status: before }).then((undone) => toastResult(undone).ok && router.refresh()),
      },
    });
    router.refresh();
  };

  const lookUp = async (people: boolean) => {
    if (busy) return;
    setBusy(people ? "people" : "emails");
    const result = toastResult(await lookUpStartupAddresses({ id: startup.id, people }));
    setBusy(null);
    if (!result.ok) return;
    const added = result.data.emails.length - startup.emails.length;
    setStartup({ ...result.data, hiresFrom: startup.hiresFrom });
    if (result.data.noApplicationsFrom) toast("对方网站表示不接受主动申请。");
    else if (added > 0) toast(`在他们网站上找到 ${added} 个地址。`);
    else toast(people ? "他们网站没有公布任何人的个人地址。" : "他们网站没有公布申请地址。试试招聘页面。");
  };

  const score = async (profile?: string) => {
    if (scoreJob !== null) return;
    setScoreJob("");
    const result = toastResult(await startScoringStartup({ id: startup.id, profiles: profile }));
    if (result.ok && "setLevels" in result.data) {
      // The profile's levels aren't chosen yet (E24-3): where to choose them.
      const { message, href } = result.data.setLevels;
      setScoreJob(null);
      toast(message, { action: { label: "选择职级", onClick: () => window.location.assign(href) } });
      return;
    }
    setScoreJob(result.ok && "jobId" in result.data ? result.data.jobId : null);
  };

  const remove = async () => {
    setRemoving(false);
    if (toastResult(await removeStartupForGood({ id: startup.id })).ok) router.refresh();
  };

  const kicker = [
    startup.status === "DISMISSED" ? "已忽略" : applied ? "已投递" : startup.status === "SAVED" ? "已收藏" : "新",
    `${info.name} ${info.kind}${posted ? `，${posted}` : ""}`,
  ].join(" · ");

  return (
    <section
      aria-labelledby={headingId}
      className={listingPreview}
    >
      <PreviewHeader
        id={headingId}
        kicker={kicker}
        title={startup.roles[0] || startup.company}
        sub={[startup.roles[0] ? startup.company : "", startup.stage, startup.location, startup.remote && !/remote/i.test(startup.location) ? "远程" : ""].filter(Boolean).join(" · ")}
        actions={
          <>
            {startup.applicationId ? (
              <Link href={`/applications/${startup.applicationId}`} className={buttonClassName("primary", "sm")}>
                打开申请
              </Link>
            ) : !blocked && aiReady ? (
              <Link href={`/new?startup=${encodeURIComponent(startup.id)}`} className={buttonClassName("primary", "sm")}>
                开始申请 <span aria-hidden="true">→</span>
              </Link>
            ) : null}
            {startup.status !== "DISMISSED" && !applied && (
              <Button
                size="sm"
                variant="secondary"
                aria-pressed={startup.status === "SAVED"}
                aria-disabled={busy !== null || undefined}
                onClick={() => void (startup.status === "SAVED" ? move("NEW", `${startup.company} 已移回“新职位”。`) : move("SAVED", `已收藏 ${startup.company}。`))}
              >
                {startup.status === "SAVED" ? (
                  <>
                    已收藏 <span aria-hidden="true">✓</span>
                  </>
                ) : (
                  "收藏"
                )}
              </Button>
            )}
            {page && (
              <a href={page} target="_blank" rel="noopener noreferrer" className={buttonClassName("secondary", "sm")}>
                他们的网站<span aria-hidden>↗</span>
                <span className="sr-only"> （在新标签页打开）</span>
              </a>
            )}
            {!applied && startup.status !== "DISMISSED" && (
              <Button size="sm" variant="text" aria-disabled={busy !== null || undefined} onClick={() => void move("CONTACTED", `已将 ${startup.company} 标记为已投递。`)}>
                我已联系他们
              </Button>
            )}
          </>
        }
        quiet={
          startup.status === "DISMISSED" || startup.status === "CONTACTED" ? (
            <Button size="sm" variant="text" onClick={() => void move("NEW", `${startup.company} 已移回“新职位”。`)}>
              移回
            </Button>
          ) : (
            <Button size="sm" variant="text" onClick={() => void move("DISMISSED", `已忽略 ${startup.company}。`)}>
              忽略
            </Button>
          )
        }
      />

      {!aiReady && !blocked && !startup.applicationId && (
        <p className="text-meta text-muted">
          <Link href="/settings?section=ai" className="underline underline-offset-2 hover:text-ink">
            选择 AI 提供商
          </Link>{" "}
          ，即可为他们撰写申请。
        </p>
      )}
      {blocked && (
        <p role="note" className="rounded-card bg-warning-surface px-4 py-2.5 text-meta text-warning">
          对方网站表示不接受主动申请：{startup.noApplicationsFrom}。请通过已发布的职位申请。
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <PreviewCard label="为什么适合">
          {startup.reasons.length > 0 ? (
            <PreviewReasons reasons={startup.reasons} />
          ) : (
            <p className="text-sm text-muted">没有特别突出、与你档案匹配的地方。</p>
          )}
          {profileName && <p className="text-meta text-muted">最匹配：你的“{profileName}”档案</p>}
          <div className="flex flex-wrap items-center gap-3">
            <ScoreMenu profiles={profiles} disabled={scoreJob !== null} onScore={(profile) => void score(profile)}>
              <Button variant="secondary" size="sm" className="self-start" aria-disabled={scoreJob !== null || undefined} onClick={scoreJob !== null || profiles.length > 1 ? undefined : () => void score()}>
                {scoreJob !== null ? "评分中…" : startup.aiScored ? "重新评分" : "评分"}
              </Button>
            </ScoreMenu>
            {scoreJob !== null && (
              <span role="status" className="text-meta text-muted">
                {scoring?.step ?? "正在开始…"}
              </span>
            )}
          </div>
        </PreviewCard>
        <PreviewCard label="信息">
          <PreviewFacts
            facts={[
              { label: "业务", value: startup.summary },
              { label: "招聘职位", value: startup.roles.length > 1 ? startup.roles.join(", ") : "" },
              { label: "地点", value: [startup.location, startup.hiresFrom ?? ""].filter(Boolean).join(" · ") },
              { label: "申请地址", value: startup.emails.length > 0 ? <Emails emails={startup.emails} company={startup.company} headline={headline} /> : startup.emailsCheckedAt ? "未公布" : "" },
            ].filter((fact) => fact.value)}
          />
          {startup.website && !blocked && (
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              <Button size="sm" variant="text" aria-disabled={busy !== null || undefined} onClick={() => void lookUp(false)}>
                {busy === "emails" ? "查找中…" : startup.emailsCheckedAt ? "再次在网站上查找" : "在他们网站上查找地址"}
              </Button>
              {startup.emailsCheckedAt && (
                <Button size="sm" variant="text" aria-disabled={busy !== null || undefined} onClick={() => void lookUp(true)}>
                  {busy === "people" ? "查找中…" : "查找个人地址"}
                </Button>
              )}
            </div>
          )}
          {startup.peopleCheckedAt && startup.emails.some((entry) => entry.onRequest) && (
            <p className="text-meta text-muted">个人地址会在 14 天后删除，除非你联系了这家创业公司。</p>
          )}
        </PreviewCard>
      </div>

      {(startup.details || startup.summary) && (
        <div role="region" aria-label="他们的帖子" className="border-t border-line pt-5">
          <PreviewBody>{startup.details || startup.summary}</PreviewBody>
        </div>
      )}
      {startup.links.length > 0 && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-meta">
          {startup.links.map((link) => (
            <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="text-muted underline underline-offset-2 hover:text-ink">
              {link.label} ↗
            </a>
          ))}
        </p>
      )}
      <Notes id={startup.id} initial={startup.notes} />
      <Button size="sm" variant="danger-text" className="self-start" onClick={() => setRemoving(true)}>
        永久移除
      </Button>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`永久移除 ${startup.company}？`}
        description="Dossier 会删除保存的这家创业公司信息、地址和你的备注，之后的刷新也不会再包含它。已开始的申请会保留。"
        confirmLabel="永久移除"
        onConfirm={() => void remove()}
      />
    </section>
  );
}

function Notes({ id, initial }: { id: string; initial: string }) {
  const [notes, setNotes] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const save = async () => {
    if (notes === saved) return;
    if (toastResult(await saveStartupNotes({ id, notes })).ok) setSaved(notes);
  };
  return <Textarea label="备注" rows={3} value={notes} maxLength={5_000} onChange={(event) => setNotes(event.target.value)} onBlur={() => void save()} />;
}

function Emails({ emails, company, headline }: { emails: StartupEmail[]; company: string; headline: string }) {
  const copy = (email: string) =>
    void navigator.clipboard.writeText(email).then(
      () => toast(`已复制 ${email}。`),
      () => toast("无法复制，请手动选择地址。"),
    );
  return (
    <ul aria-label="他们公布的地址" className="flex flex-col gap-1.5">
      {emails.map((entry) => (
        <li key={entry.email} className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <a href={mailto(entry.email, company, headline)} className="font-medium text-link underline-offset-2 hover:underline">
            {entry.email}
          </a>
          <span className="text-meta text-muted">{entry.label === "Hiring" ? "招聘" : entry.label === "Founders" ? "创始人" : entry.label === "Person" ? "个人" : "通用"}</span>
          <button type="button" onClick={() => copy(entry.email)} className="text-meta text-muted underline underline-offset-2 hover:text-ink">
            复制
          </button>
          {/^https?:\/\//.test(entry.from) && (
            <a href={entry.from} target="_blank" rel="noopener noreferrer" className="text-meta text-muted hover:text-ink">
              公布位置 ↗
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}
