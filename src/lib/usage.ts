import { DASHBOARD_PERIODS, type DashboardPeriod } from "@/lib/dashboard";
import { SCORER_USAGE } from "@/lib/scoring/scorers";

// Tokens used per AI task (#290): the categories the Usage screen lists, and
// its figures from what AiUsage holds (src/lib/usage-data.ts).

/** Everything that asks the AI model, or Jev, for an answer, in the order the screen lists them at rest. */
export const USAGE_TASKS = [
  { task: "extract-profile", label: "导入档案", hint: "把简历读入你的档案" },
  { task: "guess-levels", label: "推测职级", hint: "用 AI 推测档案的职级" },
  { task: "translate-profile", label: "翻译档案", hint: "把档案复制成另一种语言" },
  // One row per scoring model (E25-2).
  ...SCORER_USAGE,
  { task: "extract-posting", label: "读取职位", hint: "开始申请时，解析职位的要求" },
  { task: "match-requirements", label: "匹配要求", hint: "把你的档案与职位要求对照" },
  { task: "tailor-resume", label: "撰写简历", hint: "每份申请的定制简历" },
  { task: "write-cover-letter", label: "撰写求职信", hint: "每份申请的求职信" },
  { task: "write-email", label: "撰写邮件", hint: "随申请发送的邮件" },
  { task: "regenerate-unit", label: "重写片段", hint: "重新撰写简历或求职信中的一部分" },
  { task: "refine-chat", label: "对话中修改", hint: "在申请对话中要求的修改" },
  { task: "answer-question", label: "回答问题", hint: "你就某份申请提出的问题（提问）" },
  { task: "prepare-interview", label: "面试准备", hint: "“准备”为面试生成的清单" },
  { task: "write-message", label: "起草消息", hint: "跟进消息，以及对 Offer 的回复" },
  { task: "classify-reply", label: "读取回复", hint: "后台读取 Gmail 中雇主的邮件" },
  { task: "draft-reply", label: "起草答复", hint: "你对雇主回复的答复" },
  { task: "daily-note", label: "每日笔记", hint: "仪表盘每天一条笔记" },
  { task: "connection-check", label: "连接检查", hint: "在设置中测试连接" },
] as const;

export type UsageTask = (typeof USAGE_TASKS)[number]["task"];

/** The tokens one answer used, as its server counted them; null where it didn't say. */
export type TokenCount = { input: number | null; output: number | null };

/** One answered request, as AiUsage keeps it. */
export type UsageEntry = TokenCount & {
  task: UsageTask;
  /** The provider's kind, e.g. "ANTHROPIC", or "JEV". */
  provider: string;
  model: string;
};

/** Keeps each answered request's tokens; never fails the request. */
export type UsageSink = (entry: UsageEntry) => void;

/** What AiUsage holds for one task in a period. */
export type UsageGroup = {
  task: string;
  requests: number;
  /** How many requests had input tokens reported, and their sum. */
  inputRequests: number;
  input: number;
  outputRequests: number;
  output: number;
};

/** Tokens summed over the requests whose server reported them; null when none did. */
export type TokenSum = { tokens: number | null; unreported: number };

export type UsageTotals = { requests: number; input: TokenSum; output: TokenSum; total: number | null };
type UsageRow = UsageTotals & { task: UsageTask; label: string; hint: string };
export type UsageFigures = { rows: UsageRow[]; total: UsageTotals };

const DAY_MS = 86_400_000;

/** Where `period` starts, or null for all time. */
export function usageSince(period: DashboardPeriod, now: Date): Date | null {
  const days = DASHBOARD_PERIODS.find((entry) => entry.value === period)?.days ?? null;
  return days === null ? null : new Date(now.getTime() - days * DAY_MS);
}

function sum(requests: number, reported: number, tokens: number): TokenSum {
  return { tokens: reported === 0 && requests > 0 ? null : tokens, unreported: requests - reported };
}

function totals(requests: number, input: TokenSum, output: TokenSum): UsageTotals {
  const total = input.tokens === null && output.tokens === null ? null : (input.tokens ?? 0) + (output.tokens ?? 0);
  return { requests, input, output, total };
}

/**
 * A row for every task, the ones that used the most tokens first; tasks
 * without requests keep their usual order at the end. Tasks this version
 * doesn't know are left out.
 */
export function usageFigures(groups: UsageGroup[]): UsageFigures {
  const byTask = new Map(groups.map((group) => [group.task, group]));
  const rows = USAGE_TASKS.map(({ task, label, hint }): UsageRow => {
    const group = byTask.get(task);
    const requests = group?.requests ?? 0;
    return {
      task,
      label,
      hint,
      ...totals(requests, sum(requests, group?.inputRequests ?? 0, group?.input ?? 0), sum(requests, group?.outputRequests ?? 0, group?.output ?? 0)),
    };
  });
  rows.sort((a, b) => (b.total ?? 0) - (a.total ?? 0) || b.requests - a.requests);

  const known = rows.map((row) => byTask.get(row.task)).filter((group) => group !== undefined);
  const add = (pick: (group: UsageGroup) => number) => known.reduce((total, group) => total + pick(group), 0);
  const requests = add((group) => group.requests);
  return {
    rows,
    total: totals(
      requests,
      sum(requests, add((group) => group.inputRequests), add((group) => group.input)),
      sum(requests, add((group) => group.outputRequests), add((group) => group.output)),
    ),
  };
}
