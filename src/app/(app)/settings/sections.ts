/** The settings sections (PRD §6.8), in the order of their groups (E34). */
export const SETTINGS_SECTIONS = [
  { id: "ai", label: "AI 提供商" },
  { id: "documents", label: "文档" },
  { id: "prompts", label: "提示词" },
  { id: "scoring", label: "职位评分" },
  { id: "jobs", label: "职位搜索" },
  { id: "agent", label: "求职代理" },
  { id: "google", label: "Google" },
  { id: "notifications", label: "通知" },
  { id: "connector", label: "MCP 连接器" },
  { id: "data", label: "数据与备份" },
  { id: "about", label: "关于" },
] as const;

export type SettingsSectionId = (typeof SETTINGS_SECTIONS)[number]["id"];

/** A section, or the overview of them all (E34-2). */
export type SettingsPage = SettingsSectionId | "overview";

/** The overview's groups, and the section list's (E34-2, E34-3). */
export const SETTINGS_GROUPS: readonly { label: string; sections: readonly SettingsSectionId[] }[] = [
  { label: "写作", sections: ["ai", "documents", "prompts", "scoring"] },
  { label: "找工作", sections: ["jobs", "agent"] },
  { label: "连接", sections: ["google", "notifications", "connector"] },
  { label: "你的数据 · 关于", sections: ["data", "about"] },
];

export const settingsLabel = (id: SettingsSectionId) => SETTINGS_SECTIONS.find((section) => section.id === id)!.label;

/**
 * The section in `?section=`, or the overview when it's missing or unknown
 * (ST1); "claude" is the MCP connector's old name (#281).
 */
export function settingsSectionFromParam(value: string | string[] | undefined): SettingsPage {
  if (value === "claude") return "connector";
  return SETTINGS_SECTIONS.find((section) => section.id === value)?.id ?? "overview";
}

export const settingsSectionHref = (id: SettingsPage) => (id === "overview" ? "/settings" : `/settings?section=${id}`);
