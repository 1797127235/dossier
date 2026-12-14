"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";

import { Search, SlidersHorizontal } from "lucide-react";

import { ArbeitsagenturNote } from "@/components/arbeitsagentur-note";
import { FilterChip, FilterChips, listingScreen, type ListingTab, ListingTabs, SourceBar } from "@/components/listing";
import { PageHeader } from "@/components/page-header";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { Country } from "@/lib/job-search/countries";
import { currencyOfCountry } from "@/lib/job-search/currencies";
import { ESTIMATE_STEPS } from "@/lib/fit-estimate";
import {
  describeSearch,
  FOUND_BY_AGENT,
  LIBRARY_SHOWS,
  libraryHref,
  portalsLine,
  POSTED_WITHIN,
  SALARY_STEPS,
  searchChips,
  searchHref,
  type JobSource,
  type LibraryFilters,
  type LibraryShow,
  type PastSearchDay,
  type SearchPortal,
  type SearchProblem as Problem,
  type SearchQuery,
  type ShownPosting,
  type StoredSearch,
} from "@/lib/job-search/search";
import { knownPortals, sourceInfo } from "@/lib/job-search/sources";
import { useJob } from "@/hooks/use-job";
import { COVERS, COVERS_LABELS } from "@/lib/posting-coverage";

import { acceptArbeitsagenturNote, markAllPostingsSeen, removeJobSearch, retryPortalSearch, runJobSearch, showMorePostings } from "./actions";
import { PostingResults } from "./posting-results";
import { AddPosition } from "./add-position";
import { countryCoverage, RemoteOnlyField, SearchFields } from "./search-fields";

export type JobsScreenProps = {
  /** The first portal switched on in Settings; null while none is (E22-3). */
  /** The portals switched on, in order: a search asks all of them. */
  sources: readonly JobSource[];
  /** The Bundesagentur für Arbeit is on, but its note isn't accepted yet: it isn't searched until then (#223). */
  arbeitsagenturNote?: boolean;
  /** Score opens a Claude chat, which scores through the connector (#221). */
  scoreInClaude?: boolean;
  /** Every country by name, named on the server. */
  countries: readonly Country[];
  /** What the form starts from: the search in the URL, else the last one, else the profile's. */
  query: SearchQuery;
  /** The library's filters (E22-5). */
  filters: LibraryFilters;
  /** The library through them: the first page, how many in all, and whether there are more. */
  library: { postings: ShownPosting[]; total: number; more: boolean; /** How many the employer list hides (#236). */ employers?: number };
  /** Every kept search, for "Found by". */
  searches: PastSearchDay[];
  /** The search "Found by" names, with what to ask for next; null for none. */
  foundSearch: StoredSearch | null;
  /** The URL names a search that's no longer kept. */
  missingSearch?: boolean;
  /** How many postings each kind of "Show" holds, and the Archive. */
  counts: { open: number; new: number; saved: number; applied: number; dismissed: number; archived: number };
  /** Days before an untouched posting moves to the Archive (E22-7). */
  archiveDays?: number;
  /** Now, from the server, so "3 days ago" reads the same on both sides. */
  today: string;
  /** The profiles, for Score and the Fits filter (E25-5). */
  profiles?: { id: string; name: string }[];
  /** The URL asks for a search: the form opens with it (E32-3). */
  editing?: boolean;
};

const SETTINGS_HREF = "/settings?section=jobs";

/**
 * Positions (E14-6, E22-5): the search form, and the one list of every
 * posting the searches found, once, through its filters. A search lands on
 * the list filtered to what it found.
 */
export function JobsScreen({
  sources,
  arbeitsagenturNote = false,
  scoreInClaude = false,
  countries,
  query,
  filters,
  library,
  searches,
  foundSearch,
  missingSearch = false,
  counts,
  archiveDays = 30,
  today,
  profiles = [],
  editing: editingAsked = false,
}: JobsScreenProps) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // Edit opens the whole form in place (E32-1); it starts open until the first search.
  const [editing, setEditing] = useState(editingAsked || (searches.length === 0 && !foundSearch));
  // A search that didn't work, with what was asked, for Try again.
  const [failed, setFailed] = useState<{ problem: Problem; query: SearchQuery } | null>(null);

  // Each search is kept and gets its own history entry, so Back returns to it without asking the portal again.
  const run = (next: SearchQuery) =>
    startTransition(async () => {
      const result = await runJobSearch({ query: next });
      if (!result.ok) return void toast(result.error);
      if (!result.data.ok) return void setFailed({ problem: result.data, query: next });
      setFailed(null);
      setEditing(false);
      router.push(libraryHref({ found: result.data.id }), { scroll: false });
    });

  const acceptArbeitsagentur = async () => {
    const result = toastResult(await acceptArbeitsagenturNote({}));
    if (result.ok) {
      setFailed(null);
      router.refresh();
    }
    return result.ok;
  };

  const searched = foundSearch?.query;
  const radius = foundSearch ? sourceInfo(foundSearch.source).radius && foundSearch.query.radiusKm !== null : false;
  const empty = missingSearch
    ? "那次搜索已不再保留。请重新搜索，或在“发现自”里选择另一个。"
    : filters.tab === "archive"
      ? counts.archived === 0
        ? `档案库是空的。搜索最后一次发现后 ${archiveDays} 天，仍未收藏、投递或忽略的职位会移到这里。`
        : "档案库里没有符合这些筛选条件的职位。"
    : searched && foundSearch.postings.length === 0
      ? radius
        ? `没有找到“${searched.keywords}”${searched.place ? `，范围是 ${searched.place} 周边 ${searched.radiusKm} 公里` : ""}。试试扩大范围，或减少关键词。`
        : `没有找到“${searched.keywords}”${searched.place ? `（${searched.place}）` : ""}。试试减少关键词。`
    : filters.found === FOUND_BY_AGENT && filters.show === "open"
      ? "求职代理还没有发现任何职位。它每次运行找到的职位都会出现在这里，最匹配的在前。"
    : filters.show === "saved"
      ? "还没有收藏。收藏一个职位，它就会留在这里。"
      : filters.show === "dismissed"
        ? "没有已忽略的职位。忽略过的职位不会再从任何搜索中出现，会一直留在这里。"
        : filters.show === "new"
          ? "没有新职位。这里的每个职位都已打开过。"
          : counts.open === 0
            ? "搜索职位、技能或公司。每次搜索找到的职位都会在这里列出一次，方便你随时回来，不必再次消耗搜索。"
            : "没有符合这些筛选条件的职位。";

  const asked = foundSearch?.query ?? query;
  const countryName = countries.find((country) => country.code === asked.country)?.name ?? asked.country.toUpperCase();
  const portals = foundSearch?.portals.filter((portal) => portal.status !== "skipped").length ?? 0;

  return (
    <div className={listingScreen}>
      <PageHeader
        title="职位"
        description={`来自你启用的所有门户，每个职位只列一次${profiles.length === 1 ? `，按 ${profiles[0].name} 的档案评分` : ""}。`}
        actions={
          <>
            {/* E40-2: one found where no portal reaches; it needs no portal switched on. */}
            <AddPosition />
            <Link href={SETTINGS_HREF} className="inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-ink">
              <SlidersHorizontal size={14} aria-hidden="true" />
              门户与评分
            </Link>
          </>
        }
      />
      {arbeitsagenturNote && <ArbeitsagenturNote accepted={false} onAccept={acceptArbeitsagentur} className="mx-10 mb-5 max-w-[760px]" />}
      <div className="flex flex-col gap-3 px-10 pb-4">
        {sources.length > 0 ? (
          <SourceBar
            label="搜索"
            icon={<Search size={16} />}
            chips={searchChips(asked, countryName, foundSearch?.source ?? sources[0])}
            note={foundSearch ? `搜索于 ${foundSearch.ranAt}${portals > 1 ? ` · ${portals} 个门户` : ""} · 找到 ${foundSearch.postings.length} 个` : searches.length > 0 ? null : "尚未搜索"}
            actions={
              <>
                <Button variant="secondary" size="sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>
                  {editing ? "收起" : "编辑搜索"}
                </Button>
                {!editing && (
                  <Button size="sm" aria-disabled={pending || !asked.keywords.trim() || undefined} onClick={() => !pending && asked.keywords.trim() && run(asked)}>
                    {pending ? "搜索中…" : foundSearch ? "再次搜索" : "搜索"}
                  </Button>
                )}
              </>
            }
            editor={editing && <SearchForm sources={sources} countries={countries} query={query} pending={pending} onSearch={run} />}
          />
        ) : (
          <NoSource />
        )}
        {/* Announces each search's outcome; the list itself is replaced. */}
        <p role="status" className="sr-only">
          {pending ? "搜索中…" : failed ? failed.problem.message : foundSearch ? `找到 ${foundSearch.postings.length} 个职位。` : ""}
        </p>
        {failed && <SearchProblem problem={failed.problem.problem} message={failed.problem.message} onRetry={() => run(failed.query)} />}
        {foundSearch && <FoundSearch search={foundSearch} />}
      </div>
      <LibraryBar
        filters={filters}
        searches={searches}
        counts={counts}
        countries={countries}
        archiveDays={archiveDays}
        profiles={profiles}
        // The Salary filter's amounts are in the currency of the country searched (E37-5).
        salaryCurrency={currencyOfCountry((foundSearch?.query ?? query).country)}
      />
      <div className={cn("flex flex-1 flex-col motion-safe:transition-opacity lg:min-h-[360px]", pending && "opacity-60")} aria-busy={pending || undefined}>
        <PostingResults
          // New filters start the list over; a refresh (a portal answering, More, Mark all as seen) only updates it.
          key={libraryHref(filters)}
          postings={library.postings}
          total={library.total}
          more={library.more}
          filters={filters}
          // Hidden in Positions by the employer list, and kept out of the search shown when it ran (#236).
          leftOutByEmployers={(library.employers ?? 0) + (foundSearch?.portals.reduce((sum, portal) => sum + (portal.employers ?? 0), 0) ?? 0)}
          empty={empty}
          today={today}
          scoreInClaude={scoreInClaude}
          profiles={profiles}
        />
      </div>
    </div>
  );
}

function SearchForm({
  sources,
  countries,
  query,
  pending,
  onSearch,
}: {
  sources: readonly JobSource[];
  countries: readonly Country[];
  query: SearchQuery;
  pending: boolean;
  onSearch: (query: SearchQuery) => void;
}) {
  const [form, setForm] = useState(query);
  const [errors, setErrors] = useState<{ keywords?: string; country?: string }>({});
  // Back and forward change the URL's search; the form follows.
  const [shown, setShown] = useState(query);
  if (searchHref(query) !== searchHref(shown)) {
    setShown(query);
    setForm(query);
    setErrors({});
  }

  const set = (patch: Partial<SearchQuery>) => setForm((current) => ({ ...current, ...patch }));
  const uncovered = countryCoverage(sources, form, countries).error;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const problems = {
      keywords: form.keywords.trim() ? undefined : "输入你想找的职位。",
      country: form.country ? uncovered : "选择一个国家。",
    };
    setErrors(problems);
    if (problems.keywords || problems.country) return;
    onSearch({ ...form, keywords: form.keywords.trim(), place: form.place.trim() });
  };

  return (
    <form
      role="search"
      aria-label="搜索职位"
      noValidate
      onSubmit={submit}
      className="grid grid-cols-1 items-start gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-[2fr_1.5fr_1.3fr_1fr_1fr_1fr]"
    >
      <SearchFields value={form} onChange={set} sources={sources} countries={countries} errors={errors} />
      <div className="flex flex-wrap items-center justify-between gap-4 sm:col-span-2 lg:col-span-6">
        <RemoteOnlyField value={form} onChange={set} sources={sources} />
        <Button type="submit" aria-disabled={pending || undefined}>
          {pending ? "搜索中…" : "搜索"}
        </Button>
      </div>
    </form>
  );
}

/**
 * Where postings stand and what narrows them (E22-5, E32-3): underlined tabs
 * with counts (All open · New · Saved · Applied for · Dismissed · Archive),
 * then the filters as chips and the sort. Each change is a new URL, so Back
 * undoes it.
 */
function LibraryBar({
  filters,
  searches,
  counts,
  countries,
  archiveDays,
  profiles,
  salaryCurrency,
}: {
  filters: LibraryFilters;
  searches: PastSearchDay[];
  counts: JobsScreenProps["counts"];
  countries: readonly Country[];
  archiveDays: number;
  profiles: { id: string; name: string }[];
  /** "EUR": what the Salary filter's amounts are in; empty when the country searched has none known. */
  salaryCurrency: string;
}) {
  const router = useRouter();
  const go = (change: Partial<LibraryFilters>) => router.push(libraryHref({ ...filters, ...change }), { scroll: false });
  const countOf: Record<LibraryShow, number> = { open: counts.open, new: counts.new, saved: counts.saved, applied: counts.applied, dismissed: counts.dismissed };
  const markAll = async () => {
    if (toastResult(await markAllPostingsSeen({ filters })).ok) router.refresh();
  };
  const countryName = (code: string) => countries.find((country) => country.code === code)?.name ?? code.toUpperCase();
  const tabs: ListingTab[] = [
    ...LIBRARY_SHOWS.map((option) => ({ key: option.value, label: option.value === "open" ? "全部开放" : option.label, count: countOf[option.value], href: libraryHref({ ...filters, tab: "positions", show: option.value }) })),
    // The Archive (E22-7, PL2): the sixth tab, with the same filters on what was left untouched.
    { key: "archive", label: "档案库", count: counts.archived, href: libraryHref({ ...filters, tab: "archive", show: "open" }) },
  ];
  const found = [
    { value: "", label: "不限" },
    { value: FOUND_BY_AGENT, label: "求职代理" },
    // A link from an agent run's notification (E26-4): its searches together.
    ...(filters.found?.includes(",") ? [{ value: filters.found, label: "代理的某次运行" }] : []),
    ...searches.flatMap((day) => day.searches.map((search) => ({ value: search.id, label: `${describeSearch(search.query, countryName(search.query.country), search.source)} · ${day.day} ${search.time}` }))),
  ];
  return (
    <div className="flex flex-col gap-2 border-b border-line px-10">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <ListingTabs label="职位状态" current={filters.tab === "archive" ? "archive" : filters.show} tabs={tabs} />
        <div className="flex flex-wrap items-center gap-3 pb-2">
          <FilterChips>
            <FilterChip label="发现自" value={filters.found ?? ""} options={found} onChange={(value) => go({ found: value || null })} />
            <FilterChip label="门户" value={filters.portal ?? ""} options={[{ value: "", label: "不限" }, ...knownPortals().map((portal) => ({ value: portal.id, label: portal.name }))]} onChange={(value) => go({ portal: value || null })} />
            <FilterChip label="发布时间" value={filters.age} options={POSTED_WITHIN.map((option) => ({ value: option.value, label: option.value === "any" ? "任何时间" : option.label }))} onChange={(value) => go({ age: value })} />
            {profiles.length > 1 && (
              <FilterChip label="匹配档案" value={filters.fits ?? ""} options={[{ value: "", label: "任意档案" }, ...profiles.map((profile) => ({ value: profile.id, label: profile.name }))]} onChange={(value) => go({ fits: value || null })} />
            )}
            <FilterChip label="覆盖率" value={filters.covers} options={COVERS.map((value) => ({ value, label: value === "any" ? "不限" : COVERS_LABELS[value] }))} onChange={(value) => go({ covers: value })} />
            {/* Estimate (#530): the scoring model's fit estimate, at least an amount. A second reading: Covers and Best fit go by coverage. */}
            <FilterChip
              label="估算"
              value={filters.estimate ? String(filters.estimate) : ""}
              options={[{ value: "", label: "不限" }, ...[...new Set([...ESTIMATE_STEPS, ...(filters.estimate ? [filters.estimate] : [])])].sort((a, b) => a - b).map((amount) => ({ value: String(amount), label: `至少 ${amount}` }))]}
              onChange={(value) => go({ estimate: value ? Number(value) : null })}
            />
            {/* Salary (E37-5): hides what pays under an amount a year, in the currency of the country searched; nothing is removed. */}
            <FilterChip
              label="薪资"
              value={filters.pay ? String(filters.pay) : ""}
              options={[
                { value: "", label: "不限" },
                ...[...new Set([...SALARY_STEPS, ...(filters.pay ? [filters.pay] : [])])]
                  .sort((a, b) => a - b)
                  .map((amount) => ({ value: String(amount), label: `至少 ${[filters.pay === amount ? filters.payCurrency : salaryCurrency, amount.toLocaleString("en-US")].filter(Boolean).join(" ")}` })),
              ]}
              onChange={(value) => go(value ? { pay: Number(value), payCurrency: salaryCurrency } : { pay: null, payCurrency: "" })}
            />
          </FilterChips>
          <FilterChip label="排序" value={filters.sort} options={[{ value: "fit", label: "最佳匹配" }, { value: "new", label: "最新" }]} onChange={(value) => go({ sort: value })} />
        </div>
      </div>
      {(filters.tab === "archive" || (counts.new > 0 && filters.show !== "dismissed")) && (
        <p className="pb-2.5 text-meta text-muted">
          {filters.tab === "archive" ? (
            <>
              搜索最后一次发现后 {archiveDays} 天，仍未收藏、投递或忽略的职位会移到这里。除非你手动移除，这里的职位不会被删除。{" "}
              <Link href={SETTINGS_HREF} className="underline underline-offset-2 hover:text-ink">
                修改天数
              </Link>
            </>
          ) : (
            <button type="button" onClick={() => void markAll()} className="underline underline-offset-3 hover:text-ink">
              全部标为已读
            </button>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * The search "Found by" names (E22-4): what it asked and when, its portals'
 * progress, and Search again, Show more and Remove. While portals are still
 * searching, each answer refreshes the page.
 */
function FoundSearch({ search }: { search: StoredSearch }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  // A burst of updates (a portal searching, then done, then the job done) is one refresh, after the last:
  // refreshes started together can land out of order, and an early one would show the search half-kept.
  const soon = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(soon.current), []);
  useJob(search.jobId, 0, () => {
    clearTimeout(soon.current);
    soon.current = setTimeout(() => router.refresh(), 250);
  });
  // And while the server still says it's searching, ask again every 2 seconds, so a refresh
  // that landed out of order is put right; it stops once every portal has answered.
  const stillSearching = search.portals.some((portal) => portal.status === "waiting" || portal.status === "searching");
  useEffect(() => {
    if (!stillSearching) return;
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [stillSearching, router]);
  const withMore = search.portals.filter((portal) => portal.next);
  const searching = search.portals.some((portal) => portal.status === "waiting" || portal.status === "searching");
  const more = async () => {
    if (loading) return;
    setLoading(true);
    const result = await showMorePostings({ searchId: search.id });
    setLoading(false);
    if (!result.ok) return void toast(result.error);
    if (!result.data.ok) return void toast(result.data.message);
    router.refresh();
  };
  const retry = async (portal: string) => {
    if (toastResult(await retryPortalSearch({ searchId: search.id, portal })).ok) router.refresh();
  };
  const remove = async () => {
    if (toastResult(await removeJobSearch({ id: search.id })).ok) router.push(libraryHref({}), { scroll: false });
  };
  return (
    <div className="flex flex-col gap-2">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-meta text-muted">
        {withMore.length > 0 && !searching && (
          <button type="button" onClick={() => void more()} aria-disabled={loading || undefined} className="underline underline-offset-3 hover:text-ink aria-disabled:text-faint">
            {loading ? "正在请求更多…" : withMore.length === 1 ? `更多来自 ${sourceInfo(withMore[0].id).name}` : "显示更多"}
          </button>
        )}
        <button type="button" onClick={() => void remove()} className="underline underline-offset-3 hover:text-ink">
          移除这次搜索
        </button>
      </p>
      {search.portals.length > 1 || searching || search.portals.some((portal) => portal.status !== "done" || portal.message) ? <PortalsProgress portals={search.portals} onRetry={(id) => void retry(id)} /> : null}
    </div>
  );
}

/** What a portal's status says, in words. */
function portalStatus(portal: SearchPortal): string {
  if (portal.status === "waiting") return "等待中";
  if (portal.status === "searching") return "搜索中…";
  if (portal.status === "done") return `${portal.found} 个职位${portal.message ? ` · ${portal.message}` : ""}`;
  return portal.message ?? (portal.status === "failed" ? "未响应。" : "已跳过。");
}

/**
 * A search's progress (E22-4): the line and a bar, and each portal's status,
 * shown on hover, on keyboard focus, or on a tap, with Try again for one
 * that failed.
 */
function PortalsProgress({ portals, onRetry }: { portals: SearchPortal[]; onRetry: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const listId = useId();
  const asked = portals.filter((portal) => portal.status !== "skipped");
  const finished = asked.filter((portal) => portal.status === "done" || portal.status === "failed").length;
  const share = asked.length === 0 ? 100 : Math.round((finished / asked.length) * 100);
  return (
    <div
      className="relative max-w-[560px]"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button type="button" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} className="flex w-full flex-col gap-1.5 text-left">
        <span role="status" className="text-meta text-ink">
          {portalsLine(portals)}
        </span>
        <span aria-hidden className="block h-1.5 w-full overflow-hidden rounded-full bg-track">
          <span className="block h-full rounded-full bg-primary motion-safe:transition-[width]" style={{ width: `${share}%` }} />
        </span>
      </button>
      {open && (
        <ul id={listId} aria-label="每个门户" className="absolute top-full left-0 z-20 mt-2 flex w-full flex-col gap-2 rounded-card border border-line-card bg-card p-3 shadow-lg">
          {portals.map((portal) => (
            <li key={portal.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-meta">
              <span className="font-medium text-ink">{sourceInfo(portal.id).name}</span>
              <span className={cn("text-muted", portal.status === "failed" && "text-error")}>
                {portalStatus(portal)}
                {portal.status === "failed" && (
                  <>
                    {" "}
                    <button type="button" onClick={() => onRetry(portal.id)} className="text-ink underline underline-offset-3">
                      重试 <span className="sr-only">{sourceInfo(portal.id).name}</span>
                    </button>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Before a portal is on: where to switch one on. The library still shows what earlier searches found. */
function NoSource() {
  return (
    <div className="mx-10 mb-7 flex max-w-[640px] flex-col items-start gap-3 rounded-panel border border-line-card bg-card px-7 py-7">
      <h2 className="font-serif text-section">选择搜索来源</h2>
      <p className="text-sm text-muted">
        “职位”会搜索你启用的招聘门户，例如 JSearch（LinkedIn、Indeed 等）、Adzuna 或 FreeHire。请在设置里启用它们。在此之前，不会向任何地方发送数据。
      </p>
      <Link href={SETTINGS_HREF} className={buttonClassName("primary", "md", "mt-1 hover:text-on-primary")}>
        设置职位搜索
      </Link>
    </div>
  );
}

/** A search that didn't work, and what to do about it. */
function SearchProblem({ problem, message, onRetry }: { problem: Problem["problem"]; message: string; onRetry: () => void }) {
  const toSettings = problem === "no-key" || problem === "key" || problem === "country" || problem === "changed" || problem === "off";
  return (
    <div role="alert" className="mx-10 mb-16 flex max-w-[640px] flex-col items-start gap-3 rounded-panel border border-line-card bg-card px-7 py-6">
      <p className="text-sm">{message}</p>
      {toSettings ? (
        <Link href={SETTINGS_HREF} className={buttonClassName("secondary", "sm")}>
          打开设置 → 职位搜索
        </Link>
      ) : problem === "unavailable" ? (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          重试
        </Button>
      ) : null}
    </div>
  );
}
