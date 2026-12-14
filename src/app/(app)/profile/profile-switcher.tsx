"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { DOCUMENT_LANGUAGES } from "@/lib/document-language";
import { levelRange } from "@/lib/profile-levels";

import { LevelsPicker, type LevelChoice } from "./levels-field";
import { deleteProfileAction, newProfile, renameProfileAction } from "./profiles-actions";

export type ProfileChoice = { id: string; name: string };

const START_OPTIONS = [
  { value: "empty", label: "空白" },
  { value: "copy", label: "副本" },
  { value: "file", label: "简历文件" },
] as const;
type Start = (typeof START_OPTIONS)[number]["value"];
// "Translate into", as Settings → Documents picks a language: one of the list, or another typed in.
const SAME_LANGUAGE = "";
const OTHER_LANGUAGE = "__other";

/**
 * The open profile, and switching, making, renaming and deleting profiles
 * (E24-2), at the top of Profile and Base resume. Picking one opens it on
 * this page; both pages then open it until another is picked.
 */
export function ProfileSwitcher({ profiles, current, path }: { profiles: ProfileChoice[]; current: ProfileChoice; path: "/profile" | "/resume" }) {
  const router = useRouter();
  const [dialog, setDialog] = useState<"new" | "rename" | "delete" | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const only = profiles.length <= 1;

  const remove = async () => {
    const result = toastResult(await deleteProfileAction({ id: current.id }));
    if (result.ok) router.push(`${path}?profile=${result.data.id}`);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button ref={trigger} variant="secondary" className="max-w-[320px]">
            <span className="text-muted">档案：</span> <span className="truncate">{current.name}</span>
            <ChevronDown aria-hidden className="size-4 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuLabel>你的档案</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={current.id} onValueChange={(id) => id !== current.id && router.push(`${path}?profile=${id}`)}>
            {profiles.map((profile) => (
              <DropdownMenuRadioItem key={profile.id} value={profile.id}>
                {profile.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <div role="separator" className="my-1 h-px bg-line" />
          <DropdownMenuItem onSelect={() => setDialog("new")}>新建档案…</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("rename")}>重命名“{current.name}”…</DropdownMenuItem>
          <DropdownMenuItem disabled={only} onSelect={() => setDialog("delete")}>
            删除“{current.name}”…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {dialog === "new" && <NewProfileDialog profiles={profiles} current={current} onClose={() => setDialog(null)} path={path} />}
      {dialog === "rename" && <RenameDialog current={current} onClose={() => setDialog(null)} />}
      <ConfirmDialog
        open={dialog === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={`删除“${current.name}”？`}
        description="它的分区、基础简历和设置会一并删除。共享的基本信息、语言和关于我的事实会保留，申请仍保留自己的文档。"
        confirmLabel="删除档案"
        onConfirm={() => void remove()}
        returnFocusTo={trigger}
      />
    </>
  );
}

/** A dialog with a form, a title and its buttons. */
function FormDialog({ title, onClose, onSubmit, submit, busy, children }: { title: string; onClose: () => void; onSubmit: () => void; submit: string; busy: boolean; children: ReactNode }) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(480px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu focus:outline-none"
        >
          <Dialog.Title className="font-serif text-[22px] leading-tight">{title}</Dialog.Title>
          <form
            className="flex flex-col gap-5"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              if (!busy) onSubmit();
            }}
          >
            {children}
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={onClose}>
                取消
              </Button>
              <Button type="submit" aria-disabled={busy || undefined}>
                {submit}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** New profile (M1b): empty, a copy of one, or read from a resume file. Also opened from the sidebar's "+" (E27-5). */
export function NewProfileDialog({
  profiles,
  current,
  path = "/profile",
  onClose,
}: {
  profiles: ProfileChoice[];
  current: ProfileChoice;
  path?: "/profile" | "/resume";
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [start, setStart] = useState<Start>("empty");
  const [from, setFrom] = useState(current.id);
  const [language, setLanguage] = useState(SAME_LANGUAGE);
  const [otherLanguage, setOtherLanguage] = useState("");
  const translateInto = (language === OTHER_LANGUAGE ? otherLanguage : language).trim();
  const [levels, setLevels] = useState<LevelChoice>({ from: "", to: "" });
  const range = levelRange(levels.from, levels.to);
  const [busy, setBusy] = useState(false);
  const startId = useId();
  const translating = start === "copy" && translateInto !== "";

  const make = async () => {
    if (start === "empty" && !range) return void toast("请选择这份档案适用的职级范围。");
    setBusy(true);
    const result = toastResult(await newProfile(start === "copy" ? { start, name, from, language: translateInto || undefined } : start === "empty" ? { start, name, levels: range! } : { start, name }));
    setBusy(false);
    if (!result.ok) return;
    onClose();
    router.push(start === "file" ? `/profile/import?profile=${result.data.id}` : `${path}?profile=${result.data.id}`);
  };

  return (
    <FormDialog title="新建档案" onClose={onClose} onSubmit={() => void make()} submit={busy ? (translating ? "翻译中…" : "创建中…") : "创建档案"} busy={busy}>
      <Input label="名称" hint="你给它起的名字，例如后端或前端。" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus required />
      <div className="flex flex-col gap-2">
        <span id={startId} className="text-label font-medium">
          从哪里开始
        </span>
        <SegmentedControl<Start> aria-labelledby={startId} options={[...START_OPTIONS]} value={start} onValueChange={setStart} />
        <p className="text-label text-pretty text-muted">
          {start === "empty"
            ? "只包含共享的基本信息、语言和关于我的事实，其余由你填写。"
            : start === "copy"
              ? "复制所选档案的全部内容，包括职级范围；之后修改不会影响原档案。"
              : "接下来选择文件；Dossier 会把它读入新档案并推测职级，保存前你可以检查结果。"}
        </p>
      </div>
      {start === "empty" && (
        <div className="flex flex-col gap-2">
          <span className="text-label font-medium">适用的职级范围</span>
          <LevelsPicker value={levels} onChange={setLevels} />
        </div>
      )}
      {start === "copy" && (
        <Select label="复制自" value={from} onChange={(event) => setFrom(event.target.value)}>
          {profiles.map((profile) => (
            <option key={profile.id} value={profile.id}>
              {profile.name}
            </option>
          ))}
        </Select>
      )}
      {start === "copy" && (
        <div className="flex flex-col gap-2">
          <Select
            label="翻译成"
            hint="你的 AI 模型会翻译副本中的文字：头衔、简介、经历、技能、教育和个人分区。公司、学校和项目名称保持原文。完成后请检查。"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value={SAME_LANGUAGE}>保持原语言</option>
            {DOCUMENT_LANGUAGES.map((known) => (
              <option key={known.tag} value={known.name}>
                {known.name}
              </option>
            ))}
            <option value={OTHER_LANGUAGE}>其他语言…</option>
          </Select>
          {language === OTHER_LANGUAGE && (
            <Input aria-label="其他语言" placeholder="例如斯瓦希里语" autoFocus value={otherLanguage} onChange={(event) => setOtherLanguage(event.target.value)} maxLength={40} />
          )}
        </div>
      )}
    </FormDialog>
  );
}

function RenameDialog({ current, onClose }: { current: ProfileChoice; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(current.name);
  const [busy, setBusy] = useState(false);
  const rename = async () => {
    setBusy(true);
    const result = toastResult(await renameProfileAction({ id: current.id, name }));
    setBusy(false);
    if (!result.ok) return;
    onClose();
    router.refresh();
  };
  return (
    <FormDialog title="重命名档案" onClose={onClose} onSubmit={() => void rename()} submit={busy ? "保存中…" : "保存"} busy={busy}>
      <Input label="名称" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} autoFocus required />
    </FormDialog>
  );
}
