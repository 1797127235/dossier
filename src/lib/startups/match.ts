import type { ProfileData } from "@/lib/profile";

import { reach, type Place } from "./place";
import { headerParts } from "./text";
import type { FoundStartup } from "./types";

// How well a startup fits the profile (#222), 0–100, with the reasons,
// worked out in code, so it needs no AI model and costs nothing: the
// profile's skills in what the startup does or asks for, the kind of work,
// whether it hires where the profile is (or remotely, open to its country),
// how fresh the post is, and whether there's an address to apply to.

export const MATCH_VERSION = "match@1";

/** Skills too general to say anything about a fit. */
const GENERIC = /^(agile|scrum|kanban|git|github|gitlab|jira|confluence|slack|ci\/cd( pipelines)?|communication|teamwork|leadership|problem solving|ms office|microsoft office|excel|english)$/i;

/** Kinds of work, recognised in the profile and in a startup's text. */
const FIELDS: { name: string; profile: RegExp; startup: RegExp }[] = [
  { name: "移动端", profile: /\b(android|ios|kotlin|swift|jetpack compose|react native|flutter|mobile)\b/i, startup: /\b(android|ios|mobile|kotlin|swift|react native|flutter|mobile app)\b/i },
  { name: "前端", profile: /\b(react|next\.?js|vue|angular|svelte|typescript|frontend|front-end)\b/i, startup: /\b(frontend|front-end|react|next\.?js|vue|angular|svelte|web app)\b/i },
  { name: "后端", profile: /\b(node\.?js|express|django|rails|spring|golang|rust|postgres|mongodb|backend|back-end|graphql)\b/i, startup: /\b(backend|back-end|node\.?js|api|platform engineer|distributed systems|golang|rust)\b/i },
  { name: "基础设施", profile: /\b(devops|sre|kubernetes|terraform|aws|gcp|azure|infrastructure)\b/i, startup: /\b(devops|sre|site reliability|kubernetes|infrastructure|platform)\b/i },
  { name: "数据与 AI", profile: /\b(python|machine learning|ml|pytorch|tensorflow|data science|llm|nlp)\b/i, startup: /\b(machine learning|ml engineer|ai engineer|data scientist|llm|nlp)\b/i },
  { name: "设计", profile: /\b(figma|ux|ui design|product design|designer)\b/i, startup: /\b(designer|product design|ux|ui\/ux)\b/i },
  { name: "产品", profile: /\b(product manager|product management|product owner)\b/i, startup: /\b(product manager|head of product|product lead)\b/i },
];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A skill as a pattern that matches it as a word, e.g. "Node.js" also as "nodejs". */
function skillPattern(skill: string): RegExp {
  const spelled = escape(skill.toLowerCase()).replace(/\\\.(?=js\b)/, "\\.?").replace(/\s+/g, "[\\s-]?");
  return new RegExp(`(^|[^a-z0-9+#])${spelled}($|[^a-z0-9+#])`, "i");
}

const list = (items: string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** Where a startup says it hires: its location, and the title or the post's first line. */
export const whereText = (startup: Pick<FoundStartup, "source" | "location" | "summary" | "details">) =>
  [startup.location, startup.source === "YC" ? startup.summary : headerParts(startup.details).join(" | ")].join(" | ");

export type StartupFit = { score: number; reasons: string[] };

/** How well `startup` fits the profile, with the reasons in a few words each. */
export function matchStartup(
  startup: FoundStartup,
  profile: Pick<ProfileData, "basics" | "skills" | "experience">,
  place: Place,
  now = new Date(),
): StartupFit {
  const text = [startup.company, startup.summary, startup.details, startup.roles.join(" ")].join("\n");
  const reasons: string[] = [];
  let score = 10;

  // The profile's own skills in what the startup does or asks for.
  const skills = profile.skills.map((skill) => skill.name.trim()).filter((name) => name.length > 1 && !GENERIC.test(name));
  const hits = skills.filter((skill) => skillPattern(skill).test(text));
  score += Math.min(40, hits.slice(0, 2).length * 12 + hits.slice(2).length * 5);
  if (hits.length > 0) reasons.push(`提到你技能中的 ${list(hits.slice(0, 4))}`);

  // The kind of work the profile does.
  const profileText = [profile.basics.headline, profile.basics.summary, ...profile.experience.map((role) => role.role), ...skills].join(" ");
  const field = FIELDS.find((entry) => entry.profile.test(profileText) && entry.startup.test(text));
  if (field) {
    score += 15;
    reasons.push(`招聘与你背景相符的${field.name}方向工作`);
  } else if (/\b(engineer|developer|engineering)\b/i.test(text)) {
    score += 5;
  }

  // Where it hires.
  const where = reach(whereText(startup), place);
  if (where.here === "city") {
    score += 20;
    reasons.push(`位于${place.city}`);
  } else if (where.here === "country") {
    score += 12;
    reasons.push(`位于${place.countryName}`);
  }
  if (where.remote && where.remoteOpen === true) {
    score += 12;
    reasons.push(place.countryName ? `远程，接受${place.countryName}` : "可从任何地方远程");
  } else if (where.remote && where.remoteOpen === null) {
    score += 5;
    reasons.push("远程（未说明所在地）");
  } else if (where.remote && where.remoteOnly) {
    reasons.push(`仅限${where.remoteOnly}远程`);
  }

  // How fresh it is.
  const days = startup.postedAt ? (now.getTime() - Date.parse(startup.postedAt)) / 86_400_000 : Infinity;
  if (days <= 14) {
    score += 10;
    reasons.push(days < 1 ? "今天发布" : days < 2 ? "昨天发布" : `${Math.round(days)} 天前发布`);
  } else if (days <= 45) {
    score += 5;
  }

  if (startup.stage.startsWith("YC ")) {
    score += 5;
    reasons.push(`${startup.stage} 创业公司`);
  }
  if (startup.emails.some((email) => email.label === "Hiring" || email.label === "Founders")) {
    score += 5;
    reasons.push("公布了申请地址");
  }

  return { score: Math.max(0, Math.min(100, Math.round(score))), reasons };
}
