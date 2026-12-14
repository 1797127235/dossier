import { countryName } from "./countries";
import { sourceInfo } from "./sources";

// What can go wrong when searching a job source, in words people can act on
// (E14-1). A source's own error text never reaches the screen or the logs.

export type JobSearchProblem =
  /** The source isn't offered on this server (DOSSIER_JOBS_ARBEITSAGENTUR=off). */
  | "off"
  /** The Bundesagentur für Arbeit's note hasn't been accepted yet (#223). */
  | "not-accepted"
  /** No key saved for a source that needs one. */
  | "no-key"
  /** The source refused the key. */
  | "key"
  /** The plan's searches are used up. */
  | "quota"
  /** The source doesn't list jobs in that country. */
  | "country"
  /** The source can't be reached, or failed on its side. */
  | "unavailable"
  /** The source answered in a shape Dossier doesn't know: its API changed. */
  | "changed";

export class JobSearchError extends Error {
  override name = "JobSearchError";

  constructor(
    readonly problem: JobSearchProblem,
    message: string,
    /** For the server log: the source, the call and the status, never the search. */
    readonly detail?: string,
  ) {
    super(message);
  }
}

/** How a portal is named in its errors: its name, when its quota comes back, and what its key is called ("app ID and key"). */
export type ErrorInfo = { name: string; quotaPeriod: string | null; keyWords: string };

/** The error for `problem` with `source`, worded for the screen; `info` for a portal that isn't listed (a config being tried). */
export function jobSearchError(problem: JobSearchProblem, source: string, { country = "", detail, info }: { country?: string; detail?: string; info?: ErrorInfo } = {}) {
  const { name, quotaPeriod } = info ?? sourceInfo(source);
  const keyWords = info?.keyWords ?? (source === "ADZUNA" ? "app ID and key" : "key");
  const message = {
    off: `这台服务器没有提供 ${name}。请在设置 → 职位搜索里选择其他来源。`,
    "not-accepted": `请先阅读关于 ${name} 的说明，并勾选“我已了解”，Dossier 才会搜索它。`,
    "no-key": `请先在设置 → 职位搜索里填写你的 ${name} ${keyWords}。`,
    key: `${name} 没有接受你的密钥。请在设置 → 职位搜索里检查。`,
    quota: quotaPeriod
      ? `你已经用完了 ${name} ${quotaPeriod}的搜索额度。请稍后再试，或升级套餐。`
      : `${name} 目前正在限制搜索。请等一分钟再试。`,
    country: `${name} 不提供 ${countryName(country)} 的职位。请选择其他国家，或在设置 → 职位搜索里换一个来源。`,
    unavailable: `${name} 现在没有响应。请过一分钟再试。`,
    changed:
      source === "ARBEITSAGENTUR"
        ? "劳工局的职位搜索已发生变化或没有响应。请在设置 → 职位搜索里换一个来源。"
        : `${name} 返回了 Dossier 无法理解的结果，它的服务可能已经改变。请稍后再试。`,
  }[problem];
  return new JobSearchError(problem, message, detail ? `${source}: ${detail}` : undefined);
}
