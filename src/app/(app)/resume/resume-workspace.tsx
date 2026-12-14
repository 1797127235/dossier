"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { DocumentPreview } from "@/components/documents/document-preview";
import { DownloadPdfButton } from "@/components/documents/download-pdf-button";
import { ResumeDocument } from "@/components/documents/resume-document";
import { PageHeader } from "@/components/page-header";
import { toast, toastResult } from "@/components/toast";
import { buttonClassName } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { DOCUMENT_LANGUAGES } from "@/lib/document-language";
import type { PaperSize } from "@/generated/prisma/enums";
import type { ProfileData } from "@/lib/profile";
import { saveFile } from "@/lib/save-file";
import { capLabel, DEFAULT_TAILORING_CAPS, TAILORING_CAP_CHOICES, type TailoringCaps } from "@/lib/tailoring-caps";
import type { SectionLayout } from "@/lib/resume-sections";
import { parseThemeFile, themeFile, themeFileName } from "@/lib/theme-file";
import { FIT_LEVELS, hasSidebar, PAPER_SIZES, type ThemeData } from "@/lib/themes";

import { ProfileIdProvider } from "../profile/profile-id";
import { ProfileSwitcher, type ProfileChoice } from "../profile/profile-switcher";
import { partHref } from "../profile/sections";
import { deleteTheme, duplicateTheme, importTheme, saveResumeSections, saveTheme, setBaseResumeLanguage, setBaseTheme, setFitBaseResume, setTailoringCaps } from "./actions";
import { ProfilePart } from "./profile-part";
import { SectionsPanel } from "./sections-panel";
import { draftFrom, ThemeBuilder, type ThemeDraft } from "./theme-builder";
import { ThemePicker } from "./theme-picker";

export type ResumeWorkspaceProps = {
  /** The profile whose Base resume this is (E24-1), and every profile, for the switcher (E24-2). */
  profileId: string;
  profiles: ProfileChoice[];
  profile: ProfileData;
  themes: ThemeData[];
  /** How many applications' documents use each theme, by id (E5-7). */
  usage: Record<string, number>;
  baseThemeId: string;
  paper: PaperSize;
  includeReferences: boolean;
  /** Settings → "Show each entry's skills" (E36-3), which the Base resume's Sections can differ from. */
  entrySkills: boolean;
  /** The profile's "Base resume language", for its headings and dates; null for English. */
  language: string | null;
  /** What each part of the resume is called, by its id (E36-11), for the link to where it's written. */
  partNames?: Record<string, string>;
  /** The sections' order and which are off (#297). */
  sections: SectionLayout;
  /** "Fit to one page" (public issue 69). */
  fitToPage: boolean;
  /** How many projects and section items a tailored resume carries (E36-13); 0 is all. */
  tailoring?: TailoringCaps;
  /** `/resume?panel=sections` opens the Sections tab. */
  initialPanel?: Panel;
};

export type Panel = "themes" | "customize" | "sections";

/** The numbers a cap can be picked from, with the one saved when it's none of them, and All last. */
const capChoices = (saved: number) => [...new Set([...TAILORING_CAP_CHOICES, saved])].sort((a, b) => (a === 0 ? 1 : b === 0 ? -1 : a - b));

/**
 * The Base resume screen: the preview on the left and the theme panel on the
 * right, which moves below the preview on narrow windows. Picking a theme
 * shows it right away and saves it in the background; while you customise
 * one, the preview shows the draft.
 */
export function ResumeWorkspace({
  profileId,
  profiles,
  profile,
  themes: initialThemes,
  usage,
  baseThemeId,
  paper,
  includeReferences,
  entrySkills,
  language: initialLanguage,
  partNames = {},
  sections: initialSections,
  fitToPage: initialFit,
  tailoring = DEFAULT_TAILORING_CAPS,
  initialPanel = "themes",
}: ResumeWorkspaceProps) {
  const [themes, setThemes] = useState(initialThemes);
  const [fitToPage, setFitToPage] = useState(initialFit);
  const [caps, setCaps] = useState(tailoring);
  const [language, setLanguage] = useState(initialLanguage);
  // How far the resume is squeezed to fit one page (public issue 69): the
  // preview measures itself, and goes a step tighter while it runs over.
  const [fit, setFit] = useState(0);
  const [pages, setPages] = useState(1);
  const [baseId, setBaseId] = useState(baseThemeId);
  const [panel, setPanel] = useState<Panel>(initialPanel);
  const [sections, setSections] = useState(initialSections);
  const [draft, setDraft] = useState<ThemeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ThemeData | null>(null);
  // The last base theme the server confirmed, to go back to if a save fails,
  // and the last one picked, so an older failure doesn't undo a newer pick.
  const savedId = useRef(baseThemeId);
  const pickedId = useRef(baseThemeId);
  // The same for the sections' order.
  const savedSections = useRef(initialSections);
  const latestSections = useRef(initialSections);

  const base = themes.find((entry) => entry.id === baseId) ?? themes[0];
  const theme: ThemeData = draft ? { ...draft, id: draft.id ?? "draft", builtIn: false } : base;
  // The squeeze starts over from the theme as it is whenever what's on the page changes.
  const shown = [draft, base, profile, paper, includeReferences, entrySkills, language, sections, fitToPage] as const;
  const [squeezed, setSqueezed] = useState(shown);
  if (shown.some((input, index) => input !== squeezed[index])) {
    setSqueezed(shown);
    setFit(0);
  }
  const onPages = (counted: number) => {
    setPages(counted);
    if (fitToPage && counted > 1 && fit < FIT_LEVELS) setFit(fit + 1);
  };
  const changeLanguage = async (next: string | null) => {
    const before = language;
    setLanguage(next);
    if (!toastResult(await setBaseResumeLanguage({ profileId, language: next })).ok) setLanguage(before);
  };

  const toggleFit = async (next: boolean) => {
    setFitToPage(next);
    if (!toastResult(await setFitBaseResume({ profileId, fit: next })).ok) setFitToPage(!next);
  };
  const changeCap = async (which: keyof TailoringCaps, next: number) => {
    const before = caps;
    setCaps({ ...caps, [which]: next });
    if (!toastResult(await setTailoringCaps({ profileId, [which]: next })).ok) setCaps(before);
  };
  // Only sections whose items stand on their own can lose some: an inline section is one line.
  const hasOwnItems = profile.customSections.some((section) => section.format !== "INLINE" && section.items.length > 0);
  const empty =
    !profile.basics.name.trim() &&
    profile.experience.length === 0 &&
    profile.projects.length === 0 &&
    profile.education.length === 0 &&
    profile.skills.length === 0;

  // E11-3: opening or leaving the builder replaces the panel's controls, so
  // focus follows: to the theme's name, or back to the theme in use.
  const panelArea = useRef<HTMLElement>(null);
  const movedPanel = useRef(false);
  useEffect(() => {
    if (!movedPanel.current) return;
    movedPanel.current = false;
    // A frame later: the tab's content mounts after this render.
    const frame = requestAnimationFrame(() =>
      panelArea.current?.querySelector<HTMLElement>(panel === "customize" ? "input" : "[data-in-use]")?.focus(),
    );
    return () => cancelAnimationFrame(frame);
  }, [panel]);

  /** Switches panels; `moveFocus` when the control used goes away with the old panel. */
  const openPanel = (next: Panel, moveFocus = false) => {
    movedPanel.current = moveFocus;
    // Customize starts from the theme in use; leaving it discards the draft.
    setDraft(next === "customize" ? (draft ?? draftFrom(base)) : null);
    setPanel(next);
  };

  const selectTheme = async (id: string) => {
    if (id === baseId) return;
    setBaseId(id);
    pickedId.current = id;
    const result = toastResult(await setBaseTheme({ profileId, id }));
    if (result.ok) savedId.current = id;
    else if (pickedId.current === id) setBaseId(savedId.current);
  };

  const changeSections = async (next: SectionLayout) => {
    setSections(next);
    latestSections.current = next;
    const result = toastResult(await saveResumeSections({ ...next, profileId }));
    if (result.ok) savedSections.current = next;
    else if (latestSections.current === next) setSections(savedSections.current);
  };

  /** A new custom theme, now the base theme: from a copy or an imported file. */
  const addTheme = (added: ThemeData) => {
    setThemes((current) => [...current, added]);
    setBaseId(added.id);
    savedId.current = pickedId.current = added.id;
  };

  // E5-7: what can be done with the theme in use.
  const duplicate = async () => {
    const result = toastResult(await duplicateTheme({ profileId, id: base.id }));
    if (result.ok) addTheme(result.data);
  };

  const exportFile = () =>
    saveFile(new Blob([JSON.stringify(themeFile(base), null, 2)], { type: "application/json" }), themeFileName(base));

  const importFile = async (file: File) => {
    if (file.size > 100_000) return toast("这个文件太大，不可能是 Dossier 主题。");
    let json: unknown;
    try {
      json = JSON.parse(await file.text());
    } catch {
      return toast("这个文件不是 Dossier 主题。");
    }
    // Checked here for a quick answer, and again on the server.
    const read = parseThemeFile(json);
    if (!read.ok) return toast(read.error);
    const result = toastResult(await importTheme({ profileId, file: json }));
    if (result.ok) addTheme(result.data);
  };

  const remove = async (theme: ThemeData) => {
    const result = toastResult(await deleteTheme({ profileId, id: theme.id }));
    if (!result.ok) return;
    setThemes((current) => current.filter((entry) => entry.id !== theme.id));
    setBaseId(result.data.baseThemeId);
    savedId.current = pickedId.current = result.data.baseThemeId;
    // Its Delete button is gone with it: focus goes to the theme in use now.
    requestAnimationFrame(() => panelArea.current?.querySelector<HTMLElement>("[data-in-use]")?.focus());
  };

  const saveDraft = async () => {
    if (!draft) return;
    setSaving(true);
    const result = toastResult(await saveTheme({ ...draft, profileId }));
    setSaving(false);
    if (!result.ok) return;
    const saved = result.data;
    setThemes((current) =>
      current.some((entry) => entry.id === saved.id)
        ? current.map((entry) => (entry.id === saved.id ? saved : entry))
        : [...current, saved],
    );
    setBaseId(saved.id);
    savedId.current = pickedId.current = saved.id;
    openPanel("themes", true);
  };

  return (
    <ProfileIdProvider value={profileId}>
      <PageHeader
        breadcrumb={[{ label: "个人资料", href: `/profile?profile=${profileId}` }, { label: "基础简历" }]}
        title="基础简历"
        description="直接从你的个人资料生成。每份新申请都从这份简历开始，再针对职位定制。"
        actions={
          <>
            <ProfileSwitcher profiles={profiles} current={profiles.find((entry) => entry.id === profileId) ?? { id: profileId, name: "" }} path="/resume" />
            <Link href={`/profile?profile=${profileId}`} className={buttonClassName("secondary")}>
              编辑个人资料
            </Link>
            <DownloadPdfButton href={`/api/pdf?doc=base&profile=${profileId}`}>下载 PDF</DownloadPdfButton>
          </>
        }
      />
      <div className="@container flex flex-1 flex-wrap border-t border-line">
        <DocumentPreview
          label={theme.name}
          meta={(pages) => `${PAPER_SIZES[paper].label} · ${pages} 页${fit > 0 ? " · 已压缩以适配" : ""}`}
          onPages={onPages}
          notice={() =>
            empty ? (
              // E11-4: an empty page needs a way forward.
              <p role="note" className="rounded-card bg-card px-4 py-2.5 text-meta text-muted">
                简历内容来自你的个人资料。填写姓名和一两个职位，这里就会成形。{" "}
                <Link href="/profile" className="text-ink underline underline-offset-2">
                  前往个人资料
                </Link>
              </p>
            ) : null
          }
        >
          <ResumeDocument
            theme={theme}
            profile={profile}
            paper={paper}
            includeReferences={includeReferences}
            entrySkills={entrySkills}
            language={language}
            sections={sections}
            fit={fitToPage ? fit : 0}
            // Each part leads to where it's written in the profile (E36-11).
            renderUnit={({ id, className, head, children }) => (
              <ProfilePart part={id} label={partNames[id] ?? "部分"} href={partHref(id, profile, profileId)} className={className}>
                {head}
                {children}
              </ProfilePart>
            )}
            renderPart={({ id, className, children }) => (
              <ProfilePart element={id === "header" ? "header" : "div"} part={id} label={id === "header" ? "姓名与标题" : "联系方式"} href={partHref(id, profile, profileId)} className={className}>
                {children}
              </ProfilePart>
            )}
          />
        </DocumentPreview>
        <aside
          ref={panelArea}
          aria-label="主题与分区"
          className="flex flex-[1_0_300px] flex-col gap-6 border-t border-line bg-paper px-7 pt-7 pb-12 @min-[780px]:border-t-0 @min-[780px]:border-l"
        >
          <Toggle
            label="适配到一页"
            description={
              !fitToPage
                ? "关闭。简历会占用所需的页数。"
                : fit === 0
                  ? "开启。当前内容正好放得下。"
                  : pages > 1
                    ? "开启，但即使最紧凑也超过一页。请精简内容，或在“分区”中省略某个分区。"
                    : `开启。通过更紧的间距${fit >= 3 ? "和更小的字号" : fit >= 2 ? "和行距" : ""}来适配；PDF 也会如此。`
            }
            checked={fitToPage}
            onCheckedChange={(next) => void toggleFit(next)}
          />
          <Select
            label="语言"
            hint="用于标题和日期。定制文档会使用对应申请的语言。"
            value={language ?? "English"}
            onChange={(event) => void changeLanguage(event.target.value === "English" ? null : event.target.value)}
          >
            {DOCUMENT_LANGUAGES.map(({ name }) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </Select>
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-label text-muted">针对职位定制的简历</legend>
            <Select
              label="定制简历中的项目"
              hint="保留最符合职位的项目。其余会放在申请的“已省略”下，可逐个放回。工作经历始终保留。"
              value={String(caps.projects)}
              onChange={(event) => void changeCap("projects", Number(event.target.value))}
            >
              {capChoices(caps.projects).map((choice) => (
                <option key={choice} value={choice}>
                  {capLabel(choice)}
                </option>
              ))}
            </Select>
            {hasOwnItems && (
              <Select
                label="你自定义分区中的条目"
                hint="同样按匹配度挑选。条目共用一行的分区会整体保留。"
                value={String(caps.items)}
                onChange={(event) => void changeCap("items", Number(event.target.value))}
              >
                {capChoices(caps.items).map((choice) => (
                  <option key={choice} value={choice}>
                    {capLabel(choice)}
                  </option>
                ))}
              </Select>
            )}
          </fieldset>
          <Tabs value={panel} onValueChange={(value) => openPanel(value as Panel)} className="flex flex-col gap-6">
            <TabsList variant="segmented">
              <TabsTrigger value="themes">主题</TabsTrigger>
              <TabsTrigger value="customize">自定义</TabsTrigger>
              <TabsTrigger value="sections">分区</TabsTrigger>
            </TabsList>
            <TabsContent value="themes">
              <ThemePicker
                themes={themes}
                activeId={theme.id}
                userName={profile.basics.name.trim() || "你的名字"}
                onSelect={selectTheme}
                onCustomize={() => openPanel("customize", true)}
                actions={{
                  duplicate: () => void duplicate(),
                  exportFile,
                  remove: () => setDeleting(base),
                  importFile: (file) => void importFile(file),
                }}
              />
            </TabsContent>
            <TabsContent value="customize">
              {draft && (
                <ThemeBuilder
                  draft={draft}
                  onChange={setDraft}
                  onSave={saveDraft}
                  onCancel={() => openPanel("themes", true)}
                  saving={saving}
                />
              )}
            </TabsContent>
            <TabsContent value="sections">
              <SectionsPanel
                profile={profile}
                includeReferences={includeReferences}
                entrySkills={entrySkills}
                sections={sections}
                sidebar={hasSidebar(theme.layout)}
                onChange={(next) => void changeSections(next)}
              />
            </TabsContent>
          </Tabs>
        </aside>
      </div>
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={`删除“${deleting?.name ?? ""}”？`}
        description={deleteDescription(deleting ? (usage[deleting.id] ?? 0) : 0)}
        confirmLabel="删除主题"
        onConfirm={() => deleting && void remove(deleting)}
      />
    </ProfileIdProvider>
  );
}

/** What deleting the theme in use means (decided 29 September 2026: allowed while applications use it). */
function deleteDescription(applications: number): string {
  const used =
    applications === 0
      ? "没有申请使用它。"
      : `${applications} 份申请正在使用它；它们的文档将改用你的基础主题。`;
  return `${used} “Editorial”将成为你的基础主题。此操作无法撤销，但你可以先导出主题。`;
}

