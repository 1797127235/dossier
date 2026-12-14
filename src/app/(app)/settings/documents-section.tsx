"use client";

import { useRef, useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { DocumentKind, type DateFormat, type PaperSize, type Tone } from "@/generated/prisma/enums";
import { DOCUMENT_LANGUAGES } from "@/lib/document-language";
import { FILE_NAME_TOKENS, resolveFileName } from "@/lib/file-name";
import { DATE_FORMATS, DOCUMENTS_TO_WRITE, DOCUMENTS_TO_WRITE_LABELS, type DocumentsToWrite } from "@/lib/settings";
import { PAPER_SIZES } from "@/lib/themes";
import { TONES } from "@/lib/tones";
import { useAutosave } from "@/hooks/use-autosave";

import { addDocumentLanguage, updateSettings } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

export type DocumentSettings = {
  paper: PaperSize;
  dateFormat: DateFormat;
  defaultTone: Tone;
  docLanguage: string | null;
  /** The base resume's language; null is English. */
  customLanguages: string[];
  fileNamePattern: string;
  includeRefs: boolean;
  entrySkills: boolean;
  documentsToWrite: DocumentsToWrite;
};

const POSTING_LANGUAGE = "__posting";
const OTHER_LANGUAGE = "__other";

/**
 * Settings → Documents (E10-3, SET-6 to SET-9): the defaults for every new
 * application. Choices save at once, the file name once typing pauses.
 */
export function DocumentsSection({
  initial,
  preview,
}: {
  initial: DocumentSettings;
  /** For the file name's preview: the user's name and the latest application, or sample values. */
  preview: { name: string; company: string; role: string };
}) {
  const track = useTrackSave();
  const [settings, setSettings] = useState(initial);
  const [addingLanguage, setAddingLanguage] = useState(false);
  const [newLanguage, setNewLanguage] = useState("");
  const pattern = useRef<HTMLInputElement>(null);

  const change = (next: Partial<DocumentSettings>) => {
    const previous = settings;
    setSettings({ ...settings, ...next });
    void track(updateSettings(next)).then((result) => {
      if (!toastResult(result).ok) setSettings(previous);
    });
  };

  const { flush } = useAutosave(settings.fileNamePattern, (fileNamePattern) =>
    track(updateSettings({ fileNamePattern })),
  );

  const insertToken = (token: string) => {
    const input = pattern.current;
    const value = settings.fileNamePattern;
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? value.length;
    setSettings({ ...settings, fileNamePattern: value.slice(0, start) + token + value.slice(end) });
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const addLanguage = async () => {
    const result = toastResult(await track(addDocumentLanguage({ name: newLanguage })));
    if (!result.ok) return;
    const { language, added } = result.data;
    setSettings((current) => ({
      ...current,
      docLanguage: language,
      customLanguages: added ? [...current.customLanguages, language] : current.customLanguages,
    }));
    setAddingLanguage(false);
    setNewLanguage("");
    if (added) toast(`Added ${language}. Output quality depends on how well your model knows it.`);
  };

  const languages = [...DOCUMENT_LANGUAGES.map((language) => language.name), ...settings.customLanguages];
  const previewName = resolveFileName(settings.fileNamePattern, { ...preview, doc: DocumentKind.RESUME, date: new Date() });

  return (
    <>
      <SettingsSectionIntro title="文档">每份新申请的默认设置。之后仍可针对每个职位单独调整。</SettingsSectionIntro>
      <Card padding="none" className="grid gap-x-[18px] gap-y-5 px-7 py-[26px] sm:grid-cols-2">
        <Select label="纸张大小" value={settings.paper} onChange={(event) => change({ paper: event.target.value as PaperSize })}>
          {Object.entries(PAPER_SIZES).map(([value, size]) => (
            <option key={value} value={value}>
              {size.label}
            </option>
          ))}
        </Select>
        <Select label="日期格式" value={settings.dateFormat} onChange={(event) => change({ dateFormat: event.target.value as DateFormat })}>
          {DATE_FORMATS.map((format) => (
            <option key={format.value} value={format.value}>
              {format.label}
            </option>
          ))}
        </Select>
        <Select label="求职信语气" value={settings.defaultTone} onChange={(event) => change({ defaultTone: event.target.value as Tone })}>
          {Object.entries(TONES).map(([value, tone]) => (
            <option key={value} value={value}>
              {tone.label}
            </option>
          ))}
        </Select>
        <div className="flex flex-col gap-2">
          <Select
            label="文档语言"
            value={addingLanguage ? OTHER_LANGUAGE : (settings.docLanguage ?? POSTING_LANGUAGE)}
            onChange={(event) => {
              const value = event.target.value;
              if (value === OTHER_LANGUAGE) return setAddingLanguage(true);
              setAddingLanguage(false);
              change({ docLanguage: value === POSTING_LANGUAGE ? null : value });
            }}
          >
            <option value={POSTING_LANGUAGE}>职位描述的语言</option>
            {languages.map((language) => (
              <option key={language} value={language}>
                {language}
              </option>
            ))}
            <option value={OTHER_LANGUAGE}>其他语言…</option>
          </Select>
          {addingLanguage && (
            <div className="flex gap-1.5">
              <Input
                aria-label="其他语言"
                placeholder="e.g. Persian"
                // Picked on request, so the box takes focus.
                autoFocus
                className="min-w-0 flex-1"
                inputClassName="py-[9px]"
                value={newLanguage}
                onChange={(event) => setNewLanguage(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void addLanguage();
                  } else if (event.key === "Escape") setAddingLanguage(false);
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => void addLanguage()}>
                Add
              </Button>
            </div>
          )}
        </div>
        <Select
          label="要撰写的文档"
          hint="新建申请时默认撰写的内容，也可以在那里另行选择。跳过的文档之后仍可在申请中补写。"
          value={settings.documentsToWrite}
          onChange={(event) => change({ documentsToWrite: event.target.value as DocumentsToWrite })}
        >
          {DOCUMENTS_TO_WRITE.map((value) => (
            <option key={value} value={value}>
              {DOCUMENTS_TO_WRITE_LABELS[value]}
            </option>
          ))}
        </Select>

        <div className="flex flex-col gap-2.5 sm:col-span-2">
          <Input
            ref={pattern}
            label="PDF 文件名"
            inputClassName="font-mono text-[13.5px]"
            spellCheck={false}
            value={settings.fileNamePattern}
            onChange={(event) => setSettings({ ...settings, fileNamePattern: event.target.value })}
            onBlur={flush}
          />
          <span id="file-name-tokens" className="text-label text-muted">
            Click to insert
          </span>
          <div role="group" aria-labelledby="file-name-tokens" className="flex flex-wrap gap-1.5">
            {FILE_NAME_TOKENS.map(({ token, description }) => (
              <button
                key={token}
                type="button"
                title={description}
                onClick={() => insertToken(token)}
                className="flex items-baseline gap-2 rounded-control border border-line-field bg-input px-2.5 py-1.5 hover:border-line-strong"
              >
                <span className="font-mono text-label text-ink">{token}</span>{" "}
                <span className="text-xs text-muted">{description}</span>
              </button>
            ))}
          </div>
          <p className="flex flex-wrap items-baseline gap-2 text-meta text-muted">
            <span>预览</span>
            <output className="font-mono text-label [overflow-wrap:anywhere] text-ink">{previewName}</output>
          </p>
        </div>
      </Card>

      <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-2.5">
        <Toggle
          className="py-4"
          label="包含推荐人"
          description="当职位描述要求推荐人时，把推荐人加到简历里。否则不显示。"
          checked={settings.includeRefs}
          onCheckedChange={(includeRefs) => change({ includeRefs })}
        />
        <Toggle
          className="border-t border-line-card py-4"
          label="显示每段经历用到的技能"
          description="在职位或项目下方显示「技能 · …」一行，列出你关联的技能。单份简历可以不同：以它的分区设置为准。已发送的简历保持原样。"
          checked={settings.entrySkills}
          onCheckedChange={(entrySkills) => change({ entrySkills })}
        />
      </Card>
    </>
  );
}
