import { formatShortDate } from "@/lib/dates";
import type { SearchPortal } from "@/lib/job-search/search";

// How each Settings section stands (E34-1): On, Needs a look or Off, with a
// line saying what it's set to, a quieter line under it and a short note for
// the section list. Worked out here from what the server already knows, so
// the overview, the section list and the problems banner always agree.
// Pure: settings-status-data.ts gathers what it needs.

export type SectionTone = "on" | "look" | "off";

/** What's wrong, for the overview's banner: a clause to join with the others, and its fix's button. */
type SectionProblem = { summary: string; fix: string };

export type SectionStatus = {
  tone: SectionTone;
  /** "Anthropic · claude-sonnet-5-5 · tested 1.4 s" */
  state: string;
  /** "Your profile leaves the server when it writes" */
  meta: string;
  /** Under the section's name in the list: "Anthropic · claude-sonnet-5-5", or the problem. */
  note: string;
  problem: SectionProblem | null;
};

/** A portal as Settings knows it: switched on, and whether what it needs is saved. */
type PortalStatusInput = { id: string; name: string; on: boolean; setupProblem: string | null };
/** One search, newest first: when it ran and what each portal answered. */
export type SearchRunInput = { at: Date; portals: readonly SearchPortal[] };

export type StatusInputs = {
  now: Date;
  ai: {
    /** Chosen in Settings or with DOSSIER_AI_*. */
    configured: boolean;
    name: string;
    model: string;
    /** On the user's hardware (ST3). */
    local: boolean;
    /** The key: missing where it's needed, or saved but unreadable. */
    keyProblem: "missing" | "unreadable" | null;
    /** The last test of this provider, address and model; null when there's none, or it tested something else. */
    test: { at: Date; ok: boolean; seconds: number | null; error: string | null } | null;
  };
  documents: { paper: string; language: string; tone: string };
  /** How many prompts have guidance the user changed (E39-3), and how many of those Dossier's own text has moved on from. */
  prompts: { changed: number; stale: number };
  scoring: { name: string; problem: string | null; scoredThisMonth: number; /** The last score couldn't reach its model (E37-2): when, and what was said. */ unreachable?: { at: Date; message: string } | null };
  jobs: { portals: readonly PortalStatusInput[]; runs: readonly SearchRunInput[] };
  agent: {
    enabled: boolean;
    searches: number;
    hour: number;
    maxDrafts: number;
    /** When it runs next, in words: "tomorrow at 07:00". */
    nextRun: string | null;
    /** The last finished run: when, and whether it failed. */
    lastRun: { at: Date; failed: boolean; message: string | null } | null;
    /** What stops it running at all, such as a portal without its key. */
    setupProblem: string | null;
  };
  google: { status: "not-configured" | "disconnected" | "connected"; email: string | null; canRead: boolean; canUseCalendar: boolean; lastSync: string | null; problem: string | null };
  notifications: { channels: readonly { name: string; summary: string; paused: boolean }[]; lastSent: string | null };
  connector: { on: boolean };
  data: { nightly: boolean; retentionDays: number; lastBackup: Date | null; lastBackupWords: string | null; problem: string | null };
  about: { version: string; update: string | null; database: string; applications: number };
};

/** The sections whose problems the banner lists, in the order it lists them (ST2). */
export const PROBLEM_ORDER = ["ai", "jobs", "scoring", "agent", "google", "notifications", "data", "about"] as const;

const DAY = 86_400_000;
/** A nightly backup older than this needs a look (ST2). */
const BACKUP_DAYS = 3;

const on = (state: string, meta: string, note = state): SectionStatus => ({ tone: "on", state, meta, note, problem: null });
const off = (state: string, meta: string, note = "已关闭"): SectionStatus => ({ tone: "off", state, meta, note, problem: null });
const look = (state: string, meta: string, note: string, problem: SectionProblem): SectionStatus => ({ tone: "look", state, meta, note, problem });

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const hourOf = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

function aiStatus({ ai }: StatusInputs, now: Date): SectionStatus {
  if (!ai.configured) return off("还没有选择 AI 提供商", "选择之前 Dossier 不会撰写任何内容", "尚未选择");
  const meta = ai.local ? "所有数据都留在本机" : "撰写时，你的档案会离开服务器";
  const name = [ai.name, ai.model].filter(Boolean).join(" · ");
  if (ai.keyProblem === "missing") return look(name, "需要 API 密钥才能撰写", "缺少密钥", { summary: `${ai.name} 的密钥缺失`, fix: "添加密钥" });
  if (ai.keyProblem === "unreadable") return look(name, "请重新输入：已保存的密钥无法读取", "密钥无法读取", { summary: `${ai.name} 的密钥无法读取`, fix: "输入密钥" });
  if (ai.test && !ai.test.ok) {
    return look(name, ai.test.error ?? "连接测试失败", "测试失败", { summary: `AI 连接测试于 ${formatShortDate(ai.test.at, now)} 失败`, fix: "重新测试" });
  }
  const tested = ai.test?.ok && ai.test.seconds !== null ? ` · 测试耗时 ${ai.test.seconds} 秒` : "";
  return on(`${name}${tested}`, meta, name);
}

/**
 * A portal's trouble (E34-1, ST2): out of searches in its last search, or
 * failed in its last two, since the first of those failures.
 */
export function portalTrouble(id: string, runs: readonly SearchRunInput[]): { kind: "quota" | "failing"; since: Date; message: string | null } | null {
  // Its own answers, newest first; a skip for a country it doesn't cover says nothing about it.
  const answers = runs.flatMap((run) => run.portals.filter((portal) => portal.id === id && (portal.status !== "skipped" || portal.problem === "quota")).map((portal) => ({ at: run.at, portal })));
  const [last, before] = answers;
  if (!last) return null;
  if (last.portal.status === "skipped") return { kind: "quota", since: last.at, message: last.portal.message };
  if (last.portal.status !== "failed" || before?.portal.status !== "failed") return null;
  let since = before.at;
  for (const answer of answers.slice(2)) {
    if (answer.portal.status !== "failed") break;
    since = answer.at;
  }
  return { kind: "failing", since, message: last.portal.message };
}

function jobsStatus({ jobs }: StatusInputs, now: Date): SectionStatus {
  const switchedOn = jobs.portals.filter((portal) => portal.on);
  if (switchedOn.length === 0) return off("没有开启任何招聘网站", "选择 Dossier 去哪里查找职位");
  const problems = switchedOn.flatMap((portal) => {
    if (portal.setupProblem) return [{ portal, text: portal.setupProblem, summary: `${portal.name} 需要密钥`, note: `${portal.name} 需要密钥` }];
    const trouble = portalTrouble(portal.id, jobs.runs);
    if (!trouble) return [];
    return trouble.kind === "quota"
      ? [{ portal, text: trouble.message ?? `${portal.name} 的搜索次数已用完`, summary: `${portal.name} 的搜索次数已用完`, note: `${portal.name} 的搜索次数已用完` }]
      : [{ portal, text: trouble.message ?? "", summary: `${portal.name} 自 ${formatShortDate(trouble.since, now)} 起一直失败`, note: `${portal.name} 已停止工作` }];
  });
  const working = switchedOn.filter((portal) => !problems.some((problem) => problem.portal === portal));
  const meta = working.map((portal) => portal.name).join("、") || "没有可用的网站";
  if (problems.length === 0) return on(switchedOn.length === 1 ? `${switchedOn[0].name} 已开启` : `${switchedOn.length} 个招聘网站已开启`, meta, switchedOn.map((portal) => portal.name).join("、"));
  const [first] = problems;
  const state = `${switchedOn.length} 个招聘网站中有 ${working.length} 个可用。${first.summary}。`;
  return look(state, meta, first.note, { summary: problems.map((problem) => problem.summary).join("、"), fix: `修复 ${first.portal.name}` });
}

function scoringStatus({ scoring }: StatusInputs): SectionStatus {
  const meta = scoring.scoredThisMonth === 0 ? "本月还没有评分" : `本月已评分 ${scoring.scoredThisMonth} 个职位`;
  if (scoring.problem) return look(scoring.name, scoring.problem, "需要检查", { summary: "评分无法运行", fix: "修复评分" });
  // Not "on" while the last score couldn't reach its model (E37-2): the next one that works says so again.
  if (scoring.unreachable) return look(scoring.name, scoring.unreachable.message, "无法连接", { summary: "评分无法连接其模型", fix: "查看评分" });
  return on(`${scoring.name}，附带理由`, meta, scoring.name);
}

function agentStatus({ agent }: StatusInputs, now: Date): SectionStatus {
  if (!agent.enabled) return off("每天搜索并起草合适的申请", "已关闭");
  const state = `每天 ${hourOf(agent.hour)} 搜索 ${agent.searches} 次 · 最多起草 ${agent.maxDrafts} 份`;
  const meta = agent.nextRun ? `下次运行：${agent.nextRun}` : "等待首次运行";
  if (agent.setupProblem) return look(state, agent.setupProblem, "无法运行", { summary: "求职代理无法运行", fix: "查看求职代理" });
  if (agent.lastRun?.failed) {
    return look(state, agent.lastRun.message ?? "上次运行失败", "上次运行失败", { summary: `求职代理于 ${formatShortDate(agent.lastRun.at, now)} 的运行失败`, fix: "查看求职代理" });
  }
  return on(state, meta, `已开启 · 每天 ${hourOf(agent.hour)}`);
}

function googleStatus({ google }: StatusInputs): SectionStatus {
  if (google.status !== "connected") return off("Gmail 和日历", google.status === "not-configured" ? "需要先配置 Google 客户端" : "未连接");
  const parts = [google.canRead && "Gmail", google.canUseCalendar && "日历"].filter(Boolean).join("和") || "Google";
  const state = `${parts}：${google.email}`;
  if (google.problem) return look(state, google.problem, "需要检查", { summary: "Google 已停止同步", fix: "重新连接 Google" });
  return on(state, google.lastSync ? `上次检查回复：${google.lastSync}` : "尚未检查", parts);
}

function notificationsStatus({ notifications }: StatusInputs): SectionStatus {
  const { channels } = notifications;
  if (channels.length === 0) return off("邮件、ntfy 或 Webhook", "还没有通知渠道");
  const state = channels.length === 1 ? `${channels[0].name}${channels[0].summary ? `: ${channels[0].summary}` : ""}` : `${channels.length} channels`;
  const meta = notifications.lastSent ? `上次发送：${notifications.lastSent}` : "尚未发送";
  const paused = channels.find((channel) => channel.paused);
  if (paused) return look(state, meta, `${paused.name} 已暂停`, { summary: `${paused.name} 渠道已暂停`, fix: "恢复" });
  return on(state, meta, plural(channels.length, "channel"));
}

function dataStatus({ data }: StatusInputs, now: Date): SectionStatus {
  const state = data.nightly ? `每晚备份已开启 · 保留 ${data.retentionDays} 天` : "每晚备份已关闭";
  const meta = data.lastBackupWords ? `上次：${data.lastBackupWords}` : "还没有备份";
  if (data.problem) return look(state, data.problem, "备份失败", { summary: "上次备份失败", fix: "查看备份" });
  const stale = !data.lastBackup || now.getTime() - data.lastBackup.getTime() > BACKUP_DAYS * DAY;
  if (stale) return look(state, meta, "近期没有备份", { summary: `最近 ${BACKUP_DAYS} 天没有备份`, fix: "立即备份" });
  return on(state, meta, data.lastBackupWords ? `Backed up ${data.lastBackupWords}` : state);
}

function aboutStatus({ about }: StatusInputs): SectionStatus {
  const meta = `${about.database} · ${about.applications} 份申请`;
  if (about.update) return look(`当前 ${about.version} · ${about.update} 已发布`, meta, `${about.update} 已发布`, { summary: `Dossier ${about.update} 已发布`, fix: "查看更新" });
  return on(`当前 ${about.version}，已是最新`, meta, about.version);
}

/** How the AI writes: Dossier's own guidance, or how many prompts the user changed (E39-3). A changed one whose default moved on is worth a look, but nothing's wrong. */
function promptsStatus({ prompts }: StatusInputs): SectionStatus {
  if (prompts.changed === 0) return on("Dossier 自带的指引", "AI 的写作方式，你可以修改", "Dossier 自带");
  const state = `已修改 ${prompts.changed} 条提示词`;
  if (prompts.stale > 0) {
    const moved = prompts.stale === 1 ? "其中一条的 Dossier 默认文本已更新" : `其中 ${prompts.stale} 条的 Dossier 默认文本已更新`;
    return on(`${state} · ${moved}`, "仍在使用你的版本。可查看更新，或恢复默认", `已修改 ${prompts.changed} 条 · ${prompts.stale} 条待查看`);
  }
  return on(state, "其余为 Dossier 默认", `已修改 ${prompts.changed} 条`);
}

/** Every section's status. */
export function settingsStatus(inputs: StatusInputs) {
  const { now } = inputs;
  return {
    ai: aiStatus(inputs, now),
    documents: on(`${inputs.documents.paper} · ${inputs.documents.language} · ${inputs.documents.tone}`, "按你的设置生成简历和求职信", `${inputs.documents.paper} · ${inputs.documents.language}`),
    prompts: promptsStatus(inputs),
    scoring: scoringStatus(inputs),
    jobs: jobsStatus(inputs, now),
    agent: agentStatus(inputs, now),
    google: googleStatus(inputs),
    notifications: notificationsStatus(inputs),
    connector: inputs.connector.on ? on("从 Claude 等 MCP 应用使用 Dossier", "已开启") : off("从 Claude 等 MCP 应用使用 Dossier", "已关闭"),
    data: dataStatus(inputs, now),
    about: aboutStatus(inputs),
  } satisfies Record<string, SectionStatus>;
}
export type SettingsStatus = ReturnType<typeof settingsStatus>;

const NUMBERS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight"];

/**
 * The overview's banner (E34-2): "Two things to look at. Your Adzuna key
 * stopped working on 12 Nov, and Dossier 1.16 is out." and the first
 * fix, or null when nothing needs a look.
 */
export function problemsBanner(status: SettingsStatus): { title: string; summary: string; fix: { label: string; section: (typeof PROBLEM_ORDER)[number] } } | null {
  const problems = PROBLEM_ORDER.flatMap((id) => (status[id].problem ? [{ id, problem: status[id].problem! }] : []));
  if (problems.length === 0) return null;
  const count = problems.length === 1 ? "有 1 项" : `有 ${problems.length} 项`;
  const clauses = problems.map(({ problem }) => problem.summary);
  const joined = clauses.length === 1 ? clauses[0] : `${clauses.slice(0, -1).join("、")}和${clauses.at(-1)}`;
  return {
    title: `${count}需要检查。`,
    summary: `${joined}。`,
    fix: { label: problems[0].problem.fix, section: problems[0].id },
  };
}
