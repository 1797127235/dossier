"use client";

import { Popover } from "radix-ui";
import { useState, type ReactNode } from "react";

import { MoveButton } from "@/components/reorder-controls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import type { CustomSectionFormat } from "@/generated/prisma/enums";
import type { HeaderEdit, TitleLine } from "@/lib/own-edits";
import { emptyTitleLine, hasSomethingToShow, type EntryKind, type NewEntry } from "@/lib/own-entries";
import { CUSTOM_SECTION_FORMATS } from "@/lib/profile";

import { LinksField } from "../../profile/basics-section";
import { MonthYearField } from "../../profile/month-year-field";

// The forms that change what a tailored resume shows of the profile besides
// its text: the header and an entry's title line (E36-5), the skills on an
// entry's line (E36-6), and a new entry or a section of the resume's own
// (E36-7). Each opens next to its part, in a popover, so the page keeps its
// layout while it's filled in, and saves to this application alone.

/** The popover a part's form opens in, placed under the part, or under the button that opened it. */
export function DetailsPopover({ children, align = "start" }: { children: ReactNode; align?: "start" | "end" }) {
  return (
    <Popover.Portal>
      <Popover.Content
        side="bottom"
        align={align}
        sideOffset={8}
        collisionPadding={12}
        className="z-30 max-h-(--radix-popover-content-available-height) w-[min(480px,calc(100vw-24px))] overflow-y-auto rounded-card border border-line-popover bg-card p-4 shadow-menu"
      >
        {children}
      </Popover.Content>
    </Popover.Portal>
  );
}

/** What every such form has around its fields: what it changes, that it's for this resume alone, and Cancel and Save. */
function EditorForm({
  title,
  note = "仅用于这份简历，个人资料保持不变。",
  saving,
  save = "Save",
  canSave = true,
  more,
  onSubmit,
  onCancel,
  children,
}: {
  title: string;
  note?: string;
  saving: boolean;
  /** What the button that saves is called. */
  save?: string;
  canSave?: boolean;
  /** More to do from here, at the start of the buttons' row. */
  more?: ReactNode;
  onSubmit: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <form
      className="flex flex-col gap-4"
      aria-label={title}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex flex-col gap-1">
        <p className="text-[13.5px] font-medium text-ink">{title}</p>
        <p className="text-label text-pretty text-muted">{note}</p>
      </div>
      <fieldset className="grid grid-cols-2 gap-x-3 gap-y-4" disabled={saving}>
        {children}
      </fieldset>
      {/* Always in reach, however long the form: it stays at the foot of the popover while the fields scroll. */}
      <div className="sticky -bottom-4 -mx-4 -mb-4 flex flex-wrap items-center justify-end gap-1.5 border-t border-line-card bg-card px-4 py-3">
        {more && <span className="mr-auto flex items-center gap-3">{more}</span>}
        <Button type="button" variant="secondary" size="sm" onClick={onCancel} disabled={saving}>
          取消
        </Button>
        <Button type="submit" size="sm" disabled={saving || !canSave}>
          {saving ? "保存中…" : save}
        </Button>
      </div>
    </form>
  );
}

type Span = Pick<Extract<TitleLine, { kind: "experience" }>, "startYear" | "startMonth" | "endYear" | "endMonth" | "current">;

/** When it started and ended, or that it's still going. */
function SpanFields({ value, onChange, ended, ongoing }: { value: Span; onChange: (span: Partial<Span>) => void; ended: string; ongoing: string }) {
  return (
    <>
      <MonthYearField label="开始时间" value={{ month: value.startMonth, year: value.startYear }} onChange={({ month, year }) => onChange({ startMonth: month, startYear: year })} />
      <div className="flex flex-col gap-2.5">
        <MonthYearField label={ended} value={{ month: value.endMonth, year: value.endYear }} onChange={({ month, year }) => onChange({ endMonth: month, endYear: year })} disabled={value.current} />
        <Checkbox label={ongoing} checked={value.current} onChange={(event) => onChange({ current: event.target.checked })} />
      </div>
    </>
  );
}

/** The header of a tailored resume: the name, the headline and the contact details. */
export function HeaderEditor({ value, saving, onSave, onCancel }: { value: HeaderEdit; saving: boolean; onSave: (header: HeaderEdit) => void; onCancel: () => void }) {
  const [header, setHeader] = useState(value);
  const set = (change: Partial<HeaderEdit>) => setHeader((now) => ({ ...now, ...change }));
  return (
    <EditorForm title="姓名与联系方式" saving={saving} onSubmit={() => onSave(header)} onCancel={onCancel}>
      <Input className="col-span-2" label="姓名" autoComplete="off" maxLength={200} value={header.name} onChange={(event) => set({ name: event.target.value })} autoFocus />
      <Input className="col-span-2" label="职位标题" maxLength={300} value={header.headline} onChange={(event) => set({ headline: event.target.value })} />
      <Input label="邮箱" type="email" autoComplete="off" maxLength={320} value={header.email} onChange={(event) => set({ email: event.target.value })} />
      <Input label="电话" autoComplete="off" maxLength={60} value={header.phone} onChange={(event) => set({ phone: event.target.value })} />
      <Input label="城市" autoComplete="off" maxLength={120} value={header.city} onChange={(event) => set({ city: event.target.value })} />
      <Input label="国家" autoComplete="off" maxLength={120} value={header.country} onChange={(event) => set({ country: event.target.value })} />
      <LinksField links={header.links} onChange={(links) => set({ links })} onLeave={() => {}} note="每个链接会显示你在此设置的名称或地址：由这份简历的“分区”决定。" />
    </EditorForm>
  );
}

/** A skill of an entry, and whether its line shows it on this resume. */
export type EntrySkill = { id: string; name: string; shown: boolean };

/**
 * The skills a role's or project's "Skills · …" line shows on this resume
 * (E36-6): untick one to leave it off, and move one to change the order.
 */
function SkillsShown({ skills, onChange }: { skills: EntrySkill[]; onChange: (skills: EntrySkill[]) => void }) {
  const move = (from: number, to: number) => {
    const next = [...skills];
    next.splice(to, 0, ...next.splice(from, 1));
    onChange(next);
  };
  return (
    <fieldset className="col-span-2 flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-label text-muted">此行显示的技能</legend>
      <ul className="flex flex-col gap-1">
        {skills.map((skill, index) => (
          <li key={skill.id} className="flex items-center gap-1 rounded-control border border-line-card py-1 pr-1.5 pl-2.5">
            <Checkbox className="min-w-0 flex-1" label={skill.name} checked={skill.shown} onChange={(event) => onChange(skills.map((entry) => (entry.id === skill.id ? { ...entry, shown: event.target.checked } : entry)))} />
            <MoveButton label={`上移“${skill.name}”`} disabled={index === 0} onClick={() => move(index, index - 1)}>
              ↑
            </MoveButton>
            <MoveButton label={`下移“${skill.name}”`} disabled={index === skills.length - 1} onClick={() => move(index, index + 1)}>
              ↓
            </MoveButton>
          </li>
        ))}
      </ul>
      <p className="text-label text-pretty text-muted">个人资料仍会保留这条经历的所有技能。</p>
    </fieldset>
  );
}

/** A title line's fields, for the kind of entry it heads: in an entry's Details, and in a new entry's form. */
function TitleLineFields({ line, set, focus = true }: { line: TitleLine; set: (change: object) => void; focus?: boolean }) {
  const link = (label = "链接", placeholder = "example.org", first = false) => (
    <Input className="col-span-2" label={label} placeholder={placeholder} maxLength={500} value={"link" in line ? line.link : ""} onChange={(event) => set({ link: event.target.value })} autoFocus={focus && first} />
  );
  switch (line.kind) {
    case "experience":
      return (
        <>
          <Input className="col-span-2" label="职位" maxLength={200} value={line.role} onChange={(event) => set({ role: event.target.value })} autoFocus={focus} />
          <Input className="col-span-2" label="公司或组织" maxLength={200} value={line.company} onChange={(event) => set({ company: event.target.value })} />
          <Input className="col-span-2" label="关于公司或职位" hint="一行，以斜体显示在职位下方。" maxLength={300} value={line.descriptor} onChange={(event) => set({ descriptor: event.target.value })} />
          <SpanFields value={line} onChange={set} ended="结束时间" ongoing="仍在职" />
        </>
      );
    case "project":
      return (
        <>
          <Input className="col-span-2" label="项目" maxLength={200} value={line.name} onChange={(event) => set({ name: event.target.value })} autoFocus={focus} />
          {link("Link", "github.com/you/project")}
          <SpanFields value={line} onChange={set} ended="结束时间" ongoing="仍在进行" />
        </>
      );
    case "education":
      return (
        <>
          <Input className="col-span-2" label="学位或课程" maxLength={200} value={line.degree} onChange={(event) => set({ degree: event.target.value })} autoFocus={focus} />
          <Input className="col-span-2" label="学校" maxLength={200} value={line.school} onChange={(event) => set({ school: event.target.value })} />
          <SpanFields value={line} onChange={set} ended="结束时间" ongoing="仍在就读" />
        </>
      );
    case "certification":
      return (
        <>
          <Input className="col-span-2" label="颁发机构" maxLength={200} value={line.issuer} onChange={(event) => set({ issuer: event.target.value })} autoFocus={focus} />
          <MonthYearField label="获得时间" value={{ month: line.month, year: line.year }} onChange={({ month, year }) => set({ month, year })} />
          <MonthYearField label="有效期至" value={{ month: line.expiryMonth, year: line.expiryYear }} onChange={({ month, year }) => set({ expiryMonth: month, expiryYear: year })} />
          <Input className="col-span-2" label="证书编号" maxLength={200} value={line.credentialId} onChange={(event) => set({ credentialId: event.target.value })} />
          {link("Link", "verify.example.org/IDI-20481")}
        </>
      );
    case "publication":
      return link("链接", "doi.org/10.1000/xyz123，或只填 DOI", true);
    case "custom-entry":
      return (
        <>
          <Input className="col-span-2" label="标题" maxLength={3000} value={line.title} onChange={(event) => set({ title: event.target.value })} autoFocus={focus} />
          <Input className="col-span-2" label="何处或与谁" maxLength={300} value={line.subtitle} onChange={(event) => set({ subtitle: event.target.value })} />
          <SpanFields value={line} onChange={set} ended="结束时间" ongoing="仍在进行" />
          {link()}
        </>
      );
    case "custom-line":
      return link("Link", "example.org", true);
  }
}

/**
 * An entry's details: its title line, which is what the resume draws around
 * the entry's own text (E36-5), and for a role or a project that shows them,
 * the skills on its line (E36-6). A part this resume added says so, and can
 * be copied to the profile from here (E36-7).
 */
export function TitleLineEditor({
  name,
  value,
  skills: entrySkills,
  saving,
  onSave,
  onCancel,
  onAddToProfile,
}: {
  name: string;
  value: TitleLine;
  /** The entry's skills, the ones its line shows first; left out where there's no such line. */
  skills?: EntrySkill[];
  saving: boolean;
  /** `skills` are the ids its line shows, in order, when there's a line to choose for. */
  onSave: (line: TitleLine, skills?: string[]) => void;
  onCancel: () => void;
  /** "同时添加到个人资料", for a part that's this resume's alone. */
  onAddToProfile?: () => void;
}) {
  const [line, setLine] = useState(value);
  const [skills, setSkills] = useState(entrySkills);
  const set = (change: object) => setLine((now) => ({ ...now, ...change }) as TitleLine);
  return (
    <EditorForm
      title={name}
      note={onAddToProfile ? "只有这份简历包含它。个人资料保持不变，除非你也添加过去。" : undefined}
      saving={saving}
      more={
        onAddToProfile && (
          <Button type="button" variant="text" size="sm" onClick={onAddToProfile} disabled={saving}>
            同时添加到个人资料
          </Button>
        )
      }
      onSubmit={() => onSave(line, skills?.filter((skill) => skill.shown).map((skill) => skill.id))}
      onCancel={onCancel}
    >
      <TitleLineFields line={line} set={set} />
      {skills && skills.length > 0 && <SkillsShown skills={skills} onChange={setSkills} />}
    </EditorForm>
  );
}

/** What a new entry's own text is called and how it's typed, by the kind of entry: a name or a citation comes first, what was done comes after the title line. */
const ENTRY_TEXT: Record<EntryKind, { label: string; hint?: string; placeholder?: string; first: boolean; lines: number }> = {
  experience: { label: "你在这里做了什么", hint: "每行一个要点。", first: false, lines: 4 },
  project: { label: "你构建了什么", hint: "每行一个要点。", first: false, lines: 4 },
  education: { label: "备注", placeholder: "论文、荣誉或任何值得一提的内容", first: false, lines: 2 },
  certification: { label: "证书", placeholder: "认证无障碍专家", first: true, lines: 1 },
  publication: { label: "Citation", placeholder: "Doe, J., & Roe, R. (2025). A study of things. *Journal of Studies*, 12(3), 45–67.", first: true, lines: 3 },
  "custom-entry": { label: "详情", hint: "每行一个要点。", first: false, lines: 3 },
  "custom-line": { label: "文字", placeholder: "最佳论文奖，CHI 2023", first: true, lines: 2 },
  "custom-inline": { label: "条目", placeholder: "攀岩", first: true, lines: 1 },
};
/** The kinds whose text the AI writes on a resume: the others stay word for word, as in the profile. */
const WRITTEN_KINDS: readonly EntryKind[] = ["experience", "project", "education"];

/** A new entry's fields: its title line and its own text, in the order they read. */
function NewEntryFields({ kind, entry, onChange, focus = true }: { kind: EntryKind; entry: NewEntry; onChange: (entry: NewEntry) => void; focus?: boolean }) {
  const about = ENTRY_TEXT[kind];
  const text =
    about.lines === 1 ? (
      <Input className="col-span-2" label={about.label} placeholder={about.placeholder} value={entry.text} onChange={(event) => onChange({ ...entry, text: event.target.value })} autoFocus={focus && about.first} />
    ) : (
      <Textarea className="col-span-2" label={about.label} hint={about.hint} placeholder={about.placeholder} rows={about.lines} maxLength={10_000} value={entry.text} onChange={(event) => onChange({ ...entry, text: event.target.value })} autoFocus={focus && about.first} />
    );
  return (
    <>
      {about.first && text}
      {entry.line && <TitleLineFields line={entry.line} set={(change) => onChange({ ...entry, line: { ...entry.line, ...change } as TitleLine })} focus={focus && !about.first} />}
      {!about.first && text}
    </>
  );
}

/** What "Write it" needs to be offered: an AI provider, a kind of entry the AI writes, and a line or notes to write from. */
const canWrite = (kind: EntryKind, aiReady: boolean) => aiReady && WRITTEN_KINDS.includes(kind);

/** An entry the profile has and this resume doesn't. */
export type FromProfile = { unitId: string; label: string };

/**
 * "Add" on a section of a tailored resume (E36-7): an entry from the profile
 * that the resume doesn't hold, or one the profile doesn't have, filled in
 * here. "Write it" adds it with what was typed as its notes and has the AI
 * write its text from those alone.
 */
export function AddEntryForm({
  sectionName,
  kind,
  fromProfile = [],
  aiReady,
  saving,
  onAdd,
  onAddFromProfile,
  onSectionToProfile,
  onCancel,
}: {
  sectionName: string;
  kind: EntryKind;
  fromProfile?: FromProfile[];
  /** "Add this section to my profile too", for a section that's this resume's alone and one part, so it has no Details of its own. */
  onSectionToProfile?: () => void;
  aiReady: boolean;
  saving: boolean;
  /** `write` asks for the AI to write its text once it's added. */
  onAdd: (entry: NewEntry, write: boolean) => void;
  onAddFromProfile: (unitId: string) => void;
  onCancel: () => void;
}) {
  const [entry, setEntry] = useState<NewEntry>({ line: emptyTitleLine(kind), text: "" });
  const ready = hasSomethingToShow(entry);
  return (
    <EditorForm
      title={`添加到${sectionName}`}
      note="只有这份简历会包含它。之后也可以添加到个人资料。"
      saving={saving}
      save="添加"
      canSave={ready}
      more={
        canWrite(kind, aiReady) ? (
          <Button type="button" variant="secondary" size="sm" disabled={saving || !ready || !entry.text.trim()} title="说说它的大致内容，或粘贴粗略笔记：AI 会据此撰写。" onClick={() => onAdd(entry, true)}>
            让 AI 撰写
          </Button>
        ) : (
          onSectionToProfile && (
            <Button type="button" variant="text" size="sm" disabled={saving} onClick={onSectionToProfile}>
              同时将此分区添加到个人资料
            </Button>
          )
        )
      }
      onSubmit={() => onAdd(entry, false)}
      onCancel={onCancel}
    >
      {fromProfile.length > 0 && (
        <div className="col-span-2 flex flex-col gap-1.5">
          <p className="text-label text-muted">来自你的个人资料</p>
          <ul className="flex flex-col gap-1.5">
            {fromProfile.map((part) => (
              <li key={part.unitId} className="flex items-center gap-2 rounded-control border border-dashed border-line-card px-3 py-1.5">
                <span className="min-w-0 flex-1 truncate text-sm">{part.label}</span>
                <Button type="button" variant="text" size="sm" onClick={() => onAddFromProfile(part.unitId)}>
                  添加 <span className="sr-only">{part.label}</span>
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-label text-muted">或者添加个人资料中没有的内容</p>
        </div>
      )}
      <NewEntryFields kind={kind} entry={entry} onChange={setEntry} focus={fromProfile.length === 0} />
      {canWrite(kind, aiReady) && <p className="col-span-2 -mt-2 text-label text-pretty text-muted">或者用一行文字或粗略笔记说明内容，点击“让 AI 撰写”即可生成正文。</p>}
    </EditorForm>
  );
}

const FORMAT_KINDS = { ENTRIES: "custom-entry", LINES: "custom-line", INLINE: "custom-inline" } as const satisfies Record<CustomSectionFormat, EntryKind>;

/** "A section of its own" (E36-7): its name, one of the three formats the profile's own sections have, and its first item. */
export function NewSectionForm({ saving, onAdd, onCancel }: { saving: boolean; onAdd: (section: { title: string; format: CustomSectionFormat; entry: NewEntry }) => void; onCancel: () => void }) {
  const [title, setTitle] = useState("");
  const [format, setFormat] = useState<CustomSectionFormat>("LINES");
  const [entry, setEntry] = useState<NewEntry>({ line: emptyTitleLine(FORMAT_KINDS.LINES), text: "" });
  const choose = (next: CustomSectionFormat) => {
    setFormat(next);
    // The item's text stays; its other fields are the new format's.
    setEntry((now) => ({ line: emptyTitleLine(FORMAT_KINDS[next]), text: now.text }));
  };
  return (
    <EditorForm
      title="自定义分区"
      note="只有这份简历会包含它。之后也可以添加到个人资料。"
      saving={saving}
      save="添加分区"
      canSave={title.trim() !== "" && hasSomethingToShow(entry)}
      onSubmit={() => onAdd({ title, format, entry })}
      onCancel={onCancel}
    >
      <Input className="col-span-2" label="分区名称" placeholder="奖项" maxLength={100} value={title} onChange={(event) => setTitle(event.target.value)} autoFocus />
      <fieldset className="col-span-2 flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-label text-muted">格式</legend>
        <SegmentedControl aria-label="Format" value={format} onValueChange={choose} options={CUSTOM_SECTION_FORMATS.map(({ value, label }) => ({ value, label }))} />
        <p className="text-label text-pretty text-muted">{CUSTOM_SECTION_FORMATS.find((option) => option.value === format)?.hint}</p>
      </fieldset>
      <p className="col-span-2 -mb-1 text-label text-ink">它的第一个条目</p>
      <NewEntryFields key={format} kind={FORMAT_KINDS[format]} entry={entry} onChange={setEntry} focus={false} />
    </EditorForm>
  );
}

/**
 * "Add below" on a letter's greeting or one of its paragraphs (E36-8): a new
 * paragraph, as typed, or written by the AI from a line saying what it's for.
 */
export function ParagraphForm({ aiReady, saving, onAdd, onCancel }: { aiReady: boolean; saving: boolean; onAdd: (text: string, write: boolean) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const ready = text.trim() !== "";
  return (
    <EditorForm
      title="新段落"
      note={aiReady ? "自己写，或用一行说明用途，让 AI 完成其余内容。" : "它会紧接在这一部分下方。"}
      saving={saving}
      save="添加"
      canSave={ready}
      more={
        aiReady && (
          <Button type="button" variant="secondary" size="sm" disabled={saving || !ready} title="AI 会根据你的一行说明，以信件的语气和语言撰写段落。" onClick={() => onAdd(text, true)}>
            让 AI 撰写
          </Button>
        )
      }
      onSubmit={() => onAdd(text, false)}
      onCancel={onCancel}
    >
      <Textarea className="col-span-2" label="段落" placeholder="用你自己的话说明为什么选择这家公司。或者：“为什么我想转入支付领域”" rows={5} maxLength={5000} value={text} onChange={(event) => setText(event.target.value)} autoFocus />
    </EditorForm>
  );
}
