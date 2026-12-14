import type { PortalView } from "@/lib/job-search/sources";

import { WIKI, type Instruction } from "./instructions";

// The setup guide's job search step (E21-3, E22-9): where the user looks
// and for what kind of work, then the portals that cover it, several at
// once. Until the market's catalog (E23-4) these are the built-ins.

export type JobKind = "tech" | "any" | "none";

export const JOB_KINDS: readonly { value: JobKind; name: string; description: string }[] = [
  { value: "tech", name: "以科技为主", description: "科技公司的软件、设计、数据等职位。" },
  { value: "any", name: "任何类型的工作", description: "各大招聘网站上的所有领域。多数需要免费密钥，几分钟即可申请。" },
  { value: "none", name: "暂时不用", description: "你自己粘贴找到的职位。在你于设置中开启网站前，职位功能保持关闭。" },
];

/** "Remote, anywhere": only the portals that list jobs in every country. */
export const ANYWHERE = "anywhere";

/** How to set up a built-in portal, in the guide. */
export type PortalGuide = { about: string; cost: string; steps: readonly Instruction[] };

export const PORTAL_GUIDES: Readonly<Record<string, PortalGuide>> = {
  FREEHIRE: {
    about: "直接从公司招聘页读取职位，以科技为主，覆盖多数国家，包含完整正文。",
    cost: "个人使用免费，无需密钥。",
    steps: [],
  },
  ADZUNA: {
    about: "Adzuna 在 19 个国家的职位索引。它提供每则职位的开头，Dossier 会从职位页面读取其余部分。",
    cost: "免费密钥，无需银行卡。账户中会显示可搜索次数。",
    steps: [
      {
        text: "注册 Adzuna 开发者账号。表单会询问组织和网站：用途选择 **Personal job search**，网站填写你自己的页面，例如 LinkedIn 个人主页。",
        link: { href: "https://developer.adzuna.com/signup", label: "Adzuna 注册页" },
      },
      { text: "账户中会显示应用 ID 和密钥。将两者复制到下方。" },
    ],
  },
  JSEARCH: {
    about: "通过 Google for Jobs 获取 LinkedIn、Indeed、Glassdoor 和公司网站的职位，覆盖多数国家。",
    cost: "免费套餐每月有少量搜索次数，无需银行卡。页面会显示具体次数。",
    steps: [
      { text: "在 OpenWeb Ninja 开发者平台注册，并选择 JSearch 的免费套餐。", link: { href: "https://app.openwebninja.com", label: "OpenWeb Ninja" } },
      { text: "复制 API 密钥并粘贴到下方。" },
    ],
  },
  ARBEITSAGENTUR: {
    about: "德国联邦就业局：德国各类职位，来自其官方招聘板。",
    cost: "免费，无需密钥。它没有官方 API，阅读其说明后由你决定是否使用。",
    steps: [],
  },
};

/** How to set up a portal: a built-in's own guide, or what an added portal says about itself (E23-3). */
export const guideFor = (portal: Pick<PortalView, "id" | "description" | "tag">): PortalGuide => PORTAL_GUIDES[portal.id] ?? { about: portal.description, cost: portal.tag, steps: [] };

/** Whether a portal needs a key of the user's own. */
export const needsKey = (portal: Pick<PortalView, "fields">) => portal.fields.some((field) => field.type === "secret");

/** The portals that list jobs where the user looks: in their country, or in every country for remote anywhere. */
export function portalsFor<T extends { countries: readonly string[] | null }>(portals: readonly T[], where: string): T[] {
  return portals.filter((portal) => portal.countries === null || (where !== ANYWHERE && portal.countries.includes(where)));
}

/** Whether a portal starts ticked: free, with no note to accept, and for the kind of work asked. */
export function startsTicked(portal: Pick<PortalView, "fields" | "consent" | "kinds">, kind: JobKind): boolean {
  return !needsKey(portal) && portal.consent === null && portal.kinds.includes(kind);
}

export const JOB_SOURCES_HELP = `${WIKI}/Choosing-a-job-source`;
