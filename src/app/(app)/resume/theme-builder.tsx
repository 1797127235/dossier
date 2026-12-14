"use client";

import { RadioGroup } from "radix-ui";
import { useId, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PhotoPosition, SidebarStyle, ThemeFont } from "@/generated/prisma/enums";
import { cn } from "@/lib/cn";
import {
  ACCENTS,
  ALIGNMENTS,
  DATE_STYLES,
  DENSITIES,
  HEADER_STYLES,
  HEADING_STYLES,
  HIGHLIGHTS,
  LANGUAGE_STYLES,
  LAYOUTS,
  NAME_STYLES,
  PAGE_STYLES,
  PHOTO_POSITIONS,
  PHOTO_SHAPES,
  PHOTO_SIZES,
  SIDEBAR_STYLES,
  THEME_FONTS,
  WORD_MAX_LENGTH,
  accentName,
  hasSidebar,
  highlightName,
  needsHighlight,
  pageHeldBack,
  readableOnPage,
  type ThemeData,
} from "@/lib/themes";

/** A theme being customised: a custom theme's id, or null for a new one. */
export type ThemeDraft = Omit<ThemeData, "id" | "builtIn"> & { id: string | null };

/** Where the builder starts: a copy named "My theme" of a built-in, or the custom theme itself. */
export function draftFrom({ builtIn, id, ...theme }: ThemeData): ThemeDraft {
  return builtIn ? { ...theme, id: null, name: "我的主题" } : { ...theme, id };
}

const options = <T extends string>(labels: Record<T, { label: string }>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value].label }));

const FONT_OPTIONS = Object.values(ThemeFont).map((font) => ({
  value: font,
  label: THEME_FONTS[font].label,
  font: THEME_FONTS[font].family,
}));

type ThemeBuilderProps = {
  draft: ThemeDraft;
  onChange: (draft: ThemeDraft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
};

/** The Customize tab (RES-3): every change shows in the preview as you make it. */
export function ThemeBuilder({ draft, onChange, onSave, onCancel, saving }: ThemeBuilderProps) {
  // A page colour, a glow and a disc only exist in a highlight: choosing one without a highlight picks the first.
  const set =
    <K extends keyof ThemeDraft>(key: K) =>
    (value: ThemeDraft[K]) => {
      const next = { ...draft, [key]: value };
      onChange(needsHighlight(next) && !next.highlight ? { ...next, highlight: HIGHLIGHTS[0].value } : next);
    };
  // Minimal's grey and custom colours aren't swatches; keep them on offer while they're the draft's colour.
  const accents = ACCENTS.some((accent) => accent.value === draft.accent)
    ? ACCENTS
    : [{ value: draft.accent, name: accentName(draft.accent) }, ...ACCENTS];
  const split = hasSidebar(draft.layout);
  // The highlight is offered where something would draw in it: what needs one, a quote mark, or a dark panel's titles.
  const highlightUsed = needsHighlight(draft) || draft.quoteMark || (split && draft.sidebarStyle === SidebarStyle.DARK);
  const highlights = !draft.highlight || HIGHLIGHTS.some((highlight) => highlight.value === draft.highlight) ? HIGHLIGHTS : [{ value: draft.highlight, name: highlightName(draft.highlight) }, ...HIGHLIGHTS];

  return (
    <form
      className="flex flex-col gap-[22px]"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <Input
        label="主题名称"
        value={draft.name}
        maxLength={60}
        placeholder="我的主题"
        onChange={(event) => set("name")(event.target.value)}
      />
      <Choices label="标题字体" value={draft.headFont} options={FONT_OPTIONS} onChange={set("headFont")} />
      <Choices label="正文字体" value={draft.bodyFont} options={FONT_OPTIONS} onChange={set("bodyFont")} />
      <Group
        label="强调色"
        hint={readableOnPage(draft.accent, draft) ? undefined : "这个颜色偏浅，文字在上面不易阅读。换深一点的颜色会更好。"}
      >
        {(labelId) => (
          <>
            <RadioGroup.Root
              aria-labelledby={labelId}
              orientation="horizontal"
              value={draft.accent}
              onValueChange={set("accent")}
              className="flex flex-wrap gap-1.5"
            >
              {accents.map((accent) => (
                <RadioGroup.Item
                  key={accent.value}
                  value={accent.value}
                  aria-label={accent.name}
                  title={accent.name}
                  className="size-7 rounded-full data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                  style={{ background: accent.value }}
                />
              ))}
            </RadioGroup.Root>
            <CustomColor value={draft.accent} onChange={set("accent")} />
          </>
        )}
      </Group>
      <Choices label="页面" value={draft.pageStyle} options={options(PAGE_STYLES)} onChange={set("pageStyle")} />
      {highlightUsed && (
        <Group
          label="高亮色"
          hint={
            pageHeldBack(draft)
              ? "这个颜色偏深，页面会少用一些，以保持文字可读。"
              : "用于形状的第二种颜色：页面、光晕、圆盘、引号。页面上的文字不会使用它。"
          }
        >
          {(labelId) => (
            <>
              <RadioGroup.Root aria-labelledby={labelId} orientation="horizontal" value={draft.highlight} onValueChange={set("highlight")} className="flex flex-wrap gap-1.5">
                {highlights.map((highlight) => (
                  <RadioGroup.Item
                    key={highlight.value}
                    value={highlight.value}
                    aria-label={highlight.name}
                    title={highlight.name}
                    className="size-7 rounded-full border border-line-field data-[state=checked]:shadow-[0_0_0_2px_var(--color-paper),0_0_0_4px_var(--color-ink)]"
                    style={{ background: highlight.value }}
                  />
                ))}
              </RadioGroup.Root>
              <CustomColor value={draft.highlight || HIGHLIGHTS[0].value} onChange={set("highlight")} label="高亮色" />
            </>
          )}
        </Group>
      )}
      <Choices label="版式" value={draft.layout} options={options(LAYOUTS)} onChange={set("layout")} />
      {split && <Choices label="侧栏" value={draft.sidebarStyle} options={options(SIDEBAR_STYLES)} onChange={set("sidebarStyle")} />}
      {split && (
        <Checkbox
          label="在定制简历中保留此版式"
          hint="否则定制简历会把侧栏收成一栏，除非你在那里另行开启。"
          checked={draft.keepsLayout}
          onChange={(event) => set("keepsLayout")(event.target.checked)}
        />
      )}
      <Choices
        label="页眉"
        value={split ? "LEFT" : draft.align}
        options={options(ALIGNMENTS)}
        onChange={set("align")}
        disabled={split}
        hint={split ? "带侧栏的版式始终将页眉左对齐。" : undefined}
      />
      <Choices label="页眉样式" value={draft.headerStyle} options={options(HEADER_STYLES)} onChange={set("headerStyle")} />
      <Choices label="姓名" value={draft.nameStyle} options={options(NAME_STYLES)} onChange={set("nameStyle")} />
      <Choices
        label="照片"
        value={draft.photoShape}
        options={options(PHOTO_SHAPES)}
        onChange={set("photoShape")}
        hint="照片来自 个人资料 → 基本信息，前提是它在简历中显示。"
      />
      <Choices label="照片大小" value={draft.photoSize} options={options(PHOTO_SIZES)} onChange={set("photoSize")} />
      <Choices
        label="照片位置"
        // Only sidebar layouts have a sidebar to put it in; the others show it at the end of the header.
        value={!split && draft.photoPosition === PhotoPosition.SIDEBAR ? PhotoPosition.HEADER_END : draft.photoPosition}
        options={options(PHOTO_POSITIONS).filter((option) => split || option.value !== PhotoPosition.SIDEBAR)}
        onChange={set("photoPosition")}
      />
      <Choices label="分区标题" value={draft.headingStyle} options={options(HEADING_STYLES)} onChange={set("headingStyle")} />
      <Choices label="日期" value={draft.dateStyle} options={options(DATE_STYLES)} onChange={set("dateStyle")} />
      <Choices label="语言水平" value={draft.languageStyle} options={options(LANGUAGE_STYLES)} onChange={set("languageStyle")} />
      <Group label="装饰">
        {(labelId) => (
          <div role="group" aria-labelledby={labelId} className="flex flex-col gap-2.5">
            <Checkbox label="每页边缘的竖条" checked={draft.edgeBar} onChange={(event) => set("edgeBar")(event.target.checked)} />
            <Checkbox label="姓名后的光晕" checked={draft.glow} onChange={(event) => set("glow")(event.target.checked)} />
            <Checkbox label="摘要上的引号" checked={draft.quoteMark} onChange={(event) => set("quoteMark")(event.target.checked)} />
            <Checkbox label="手写体标题" checked={draft.scriptHeadline} onChange={(event) => set("scriptHeadline")(event.target.checked)} />
            <Checkbox label="页边竖排文字" checked={draft.verticalWord} onChange={(event) => set("verticalWord")(event.target.checked)} />
            {draft.verticalWord && (
              <Input
                label="文字"
                value={draft.word}
                maxLength={WORD_MAX_LENGTH}
                placeholder="简历"
                hint="留空时使用文档在其语言中的名称。招聘网站会连同简历其余内容一起读取这个文字。"
                onChange={(event) => set("word")(event.target.value)}
              />
            )}
          </div>
        )}
      </Group>
      <Choices label="间距" value={draft.density} options={options(DENSITIES)} onChange={set("density")} />
      <div className="flex gap-2 pt-1.5">
        <Button type="submit" className="flex-1" disabled={saving}>
          {saving ? "保存中…" : "保存主题"}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          取消
        </Button>
      </div>
    </form>
  );
}

const HEX = /^#[0-9a-f]{6}$/i;

/**
 * Any accent: the system colour picker, and the colour as hex to type or
 * paste ("1f6f5c" works too). Typing takes effect once it's a whole colour;
 * the rest of the time the field shows the draft's.
 */
function CustomColor({ value, onChange, label }: { value: string; onChange: (accent: string) => void; label?: string }) {
  const [typing, setTyping] = useState<string | null>(null);
  // Two of them on the form need names of their own.
  const names = label ? { picker: `自定义${label}`, hex: `${label}十六进制值` } : { picker: "自定义颜色", hex: "十六进制颜色" };
  return (
    <div className="flex items-center gap-2">
      <input
        type="color"
        aria-label={names.picker}
        title={names.picker}
        value={value}
        onChange={(event) => onChange(event.target.value.toLowerCase())}
        className="size-[34px] flex-none cursor-pointer rounded-control border border-line-field bg-card p-[3px] hover:border-line-strong"
      />
      <Input
        aria-label={names.hex}
        value={typing ?? value}
        maxLength={7}
        spellCheck={false}
        autoComplete="off"
        onFocus={() => setTyping(value)}
        onBlur={() => setTyping(null)}
        onChange={(event) => {
          const text = event.target.value.trim();
          setTyping(text);
          const hex = text.startsWith("#") ? text : `#${text}`;
          if (HEX.test(hex)) onChange(hex.toLowerCase());
        }}
        className="w-[112px]"
        inputClassName="py-[7px] font-mono text-control"
      />
    </div>
  );
}

function Group({ label, hint, children }: { label: string; hint?: string; children: (labelId: string) => ReactNode }) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-[9px]">
      <span id={labelId} className="text-label text-muted">
        {label}
      </span>
      {children(labelId)}
      {hint && <p className="text-label text-muted">{hint}</p>}
    </div>
  );
}

/** One choice out of a few, shown as chips; a radio group underneath. */
function Choices<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; font?: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Group label={label} hint={hint}>
      {(labelId) => (
        <RadioGroup.Root
          aria-labelledby={labelId}
          orientation="horizontal"
          value={value}
          onValueChange={(next) => onChange(next as T)}
          disabled={disabled}
          className="flex flex-wrap gap-1.5"
        >
          {options.map((option) => (
            <RadioGroup.Item
              key={option.value}
              value={option.value}
              className={cn(
                "rounded-control border border-line-field bg-card px-3 py-[7px] text-control text-ink hover:border-line-strong",
                "data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary",
                "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-line-field",
              )}
              style={option.font ? { fontFamily: option.font } : undefined}
            >
              {option.label}
            </RadioGroup.Item>
          ))}
        </RadioGroup.Root>
      )}
    </Group>
  );
}
