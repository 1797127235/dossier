import type { CustomSection, ProfileData } from "@/lib/profile";
import { customKey, DEFAULT_SECTION_LAYOUT, profileRows, sectionOfUnit } from "@/lib/resume-sections";

/**
 * The profile's sections, in the order they start in. Each one that goes on a
 * resume is one heading there, in the resume's usual order; Basics and the
 * Facts aren't headings. Optional ones don't count towards Profile strength (#216).
 */
export const SECTIONS = [
  {
    id: "basics",
    optional: false,
    label: "基本信息",
    title: "基本信息",
    hint: "雇主如何联系你，所有资料共用。只有你选择展示的内容才会出现在简历上。",
  },
  {
    id: "summary",
    optional: false,
    label: "标题与简介",
    title: "标题与简介",
    hint: "这份资料自己的标题和几句自我介绍：你做什么、擅长什么、在找什么。每份申请都会生成各自的版本。",
  },
  {
    id: "experience",
    optional: false,
    label: "工作经历",
    title: "工作经历",
    hint: "添加你引以为傲的职位。粗略的要点就可以，每份申请都会生成各自的润色版本。",
  },
  {
    id: "volunteering",
    optional: true,
    label: "志愿经历",
    title: "志愿经历",
    hint: "为公益或社区做的无偿工作。简历中会与工作经历分开显示，也不计入工作年限。",
  },
  {
    id: "projects",
    optional: true,
    label: "项目",
    title: "项目",
    hint: "副业项目、开源、课程作业或论文：能体现你能力的作品，尤其适合工作经历还不足以说明的时候。",
  },
  {
    id: "education",
    optional: false,
    label: "教育经历",
    title: "教育经历",
    hint: "学位和课程：有助于讲述你经历的内容。证书有单独的板块。",
  },
  {
    id: "certifications",
    optional: true,
    label: "证书",
    title: "证书",
    hint: "证书和执照，包括颁发机构和查验方式。会按你在这里设定的顺序和原文出现在简历上。",
  },
  {
    id: "publications",
    optional: true,
    label: "发表作品",
    title: "发表作品",
    hint: "论文、文章、书籍或章节，按你的引用格式填写。会按你在这里设定的顺序和原文出现在简历上。",
  },
  {
    id: "references",
    optional: true,
    label: "推荐人",
    title: "推荐人",
    hint: "愿意为你背书的人。除非你主动加入，否则不会公开。",
  },
  {
    id: "skills",
    optional: false,
    label: "技能",
    title: "技能",
    hint: "输入一项后按回车。再到“工作经历”里关联到具体职位，让 AI 知道你是在哪里用到它的。",
  },
  {
    id: "languages",
    optional: true,
    label: "语言",
    title: "语言",
    hint: "你会说的语言，以及熟练程度。",
  },
  {
    id: "facts",
    optional: true,
    label: "关于我",
    title: "关于我",
    hint: "资料其他部分没写、但 AI 应该知道的信息。撰写简历和求职信时它会参考这些内容，但绝不会把它们原样列进简历。",
  },
] as const;

export type SectionId = (typeof SECTIONS)[number]["id"];
/** A section the user made (#298). */
type CustomSectionId = `custom:${string}`;
export type ProfileSectionId = SectionId | CustomSectionId;
/** What the Profile page can show: a section, the form that adds one (#338), or the jobs the profile is for (E24-3). */
export type ProfilePage = ProfileSectionId | "new" | "target";

export type NavSection = { id: ProfileSectionId; optional: boolean; label: string; title: string; hint: string };

/** The sections in the nav's order, which is also the order new resumes start with. */
export function navSections(customSections: readonly CustomSection[], order: readonly string[] = DEFAULT_SECTION_LAYOUT.order): NavSection[] {
  const custom = customSections.map(
    (section): NavSection => ({
      id: `custom:${section.id}`,
      optional: true,
      label: section.title.trim() || "未命名板块",
      title: section.title.trim() || "未命名板块",
      hint: "你创建的板块，会按原样出现在简历上。",
    }),
  );
  const all: readonly NavSection[] = [...SECTIONS, ...custom];
  return profileRows(order, customSections.map((section) => customKey(section.id))).flatMap((key) => all.find((section) => section.id === key) ?? []);
}

/** The section in `?section=`, or Basics when it's missing or unknown. */
export function sectionFromParam(value: string | string[] | undefined, customSections: readonly CustomSection[] = []): ProfilePage {
  if (value === "new" || value === "target") return value;
  return navSections(customSections).find((section) => section.id === value)?.id ?? "basics";
}

/** A section of the Profile page, of a given profile (E24-2) or of the one last opened. */
export const sectionHref = (id: ProfilePage, profileId?: string) => `/profile?section=${id}${profileId ? `&profile=${profileId}` : ""}`;

/**
 * Where a part of a resume is edited in the profile (E36-11): its section,
 * with the entry it belongs to open when it has one. The header's name and
 * contact details are in Basics; a part the profile no longer has goes there too.
 */
export function partHref(part: string, profile: ProfileData, profileId?: string): string {
  const section = part === "header" || part === "contact" ? "basics" : (sectionOfUnit(part, profile) ?? "basics");
  const entry = section !== "basics" && part.includes(":") && !part.startsWith("custom-inline:") ? part.slice(part.indexOf(":") + 1) : null;
  return `${sectionHref(section as ProfilePage, profileId)}${entry ? `&entry=${encodeURIComponent(entry)}` : ""}`;
}

/** Sections every profile shares (E33-1): the nav tags them "All profiles". */
export const SHARED_SECTIONS: ReadonlySet<string> = new Set(["basics", "languages", "facts"]);
