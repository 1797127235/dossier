"use client";

import { Lock } from "lucide-react";
import { useRef, useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { GUIDANCE_MAX } from "@/lib/ai/guidance";
import type { PromptEntry } from "@/lib/ai/prompt-catalog";
import { cn } from "@/lib/cn";

import { restoreGuidanceText, saveGuidanceText } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

/**
 * Settings → Prompts (E39-3): how the AI writes, as far as it's the user's
 * to say. Each of the ten prompts that write, by what it writes, and the
 * pieces several of them share. A prompt's guidance is a box to edit; the
 * part Dossier needs as it is sits below it, shown and locked.
 */
export function PromptsSection({ prompts }: { prompts: PromptEntry[] }) {
  const group = (name: PromptEntry["group"]) => prompts.filter((prompt) => prompt.group === name);
  return (
    <>
      <SettingsSectionIntro title="提示词">
        How the AI writes for you. Change the guidance for any of these and it&apos;s used from the next thing written; the part under it stays as it is, so the documents still work and nothing gets made up.
      </SettingsSectionIntro>
      <section aria-labelledby="prompts-own" className="flex flex-col gap-2.5">
        <h3 id="prompts-own" className="text-label text-muted">
          What it writes
        </h3>
        {group("prompts").map((prompt) => (
          <Prompt key={prompt.key} prompt={prompt} />
        ))}
      </section>
      <section aria-labelledby="prompts-shared" className="flex flex-col gap-2.5">
        <h3 id="prompts-shared" className="text-label text-muted">
          Shared: changed once, for every prompt that uses it
        </h3>
        {group("shared").map((prompt) => (
          <Prompt key={prompt.key} prompt={prompt} />
        ))}
      </section>
    </>
  );
}

const count = (text: string) => text.trim().length.toLocaleString("en-US");

/** One prompt, or one shared piece: closed until it's opened, with whether it's changed. */
function Prompt({ prompt }: { prompt: PromptEntry }) {
  const track = useTrackSave();
  // What's saved, which the page gives us once and saving keeps up to date.
  const [mine, setMine] = useState(prompt.mine);
  const [text, setText] = useState(prompt.mine?.text ?? prompt.own);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const restoreButton = useRef<HTMLButtonElement>(null);
  const saved = mine?.text ?? prompt.own;
  const dirty = text.trim() !== saved.trim();
  const tooLong = text.trim().length > GUIDANCE_MAX;
  const stale = mine !== null && mine.from < prompt.version;

  const save = async () => {
    setBusy(true);
    const result = toastResult(await track(saveGuidanceText({ key: prompt.key, text })));
    setBusy(false);
    if (!result.ok) return;
    setMine(result.data.changed ? { text: text.trim(), from: prompt.version } : null);
    setText(result.data.changed ? text.trim() : prompt.own);
    toast(result.data.changed ? `Saved. ${prompt.name} is written your way from now on.` : `That's Dossier's own text, so ${prompt.name.toLowerCase()} is as it was.`);
  };
  const restore = async () => {
    setBusy(true);
    const result = toastResult(await track(restoreGuidanceText({ key: prompt.key })));
    setBusy(false);
    if (!result.ok) return;
    setMine(null);
    setText(prompt.own);
    toast("已恢复 Dossier 的原文。");
  };

  return (
    <details className="group rounded-card border border-line-card bg-card open:shadow-control">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-card px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span aria-hidden="true" className="text-[10px] text-muted group-open:rotate-90 motion-safe:transition-transform">
          ▶
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-sm font-medium">{prompt.name}</span>
          <span className="truncate text-label text-muted">{prompt.about}</span>
        </span>
        {mine && <span className={cn("flex-none rounded-full px-2 py-0.5 text-label", stale ? "bg-warning-surface text-warning" : "bg-track text-ink")}>{stale ? "已修改 · Dossier 的原文后来有更新" : "已修改"}</span>}
      </summary>
      <div className="flex flex-col gap-4 border-t border-line-card px-4 py-4">
        {stale && (
          <div role="note" className="flex flex-col gap-2 rounded-control border border-warning-line bg-warning-surface p-3">
            <p className="text-label text-pretty text-ink">Dossier 的原文在你修改后又有更新。目前仍在用的是你的版本。这是新版本；点「恢复默认」即可采用。</p>
            <p className="rounded-control bg-card p-3 text-meta whitespace-pre-wrap text-ink">{prompt.own}</p>
          </div>
        )}
        <Textarea
          label={prompt.group === "prompts" ? "写作方式" : "内容"}
          hint={`${count(text)} of ${GUIDANCE_MAX.toLocaleString("en-US")} characters.${mine || dirty ? "" : " This is Dossier’s own text."}`}
          error={tooLong ? `Too long: keep it under ${GUIDANCE_MAX.toLocaleString("en-US")} characters, so the prompt still fits a small model with your profile and the posting.` : undefined}
          textareaClassName="min-h-40 font-mono text-[13px] leading-[1.6]"
          spellCheck
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={busy || !dirty || tooLong} onClick={() => void save()}>
            {busy ? "保存中…" : "保存"}
          </Button>
          {dirty && (
            <Button variant="text" size="sm" disabled={busy} onClick={() => setText(saved)}>
              Discard my edits
            </Button>
          )}
          <Button ref={restoreButton} variant="secondary" size="sm" className="ml-auto" disabled={busy || !mine} onClick={() => setConfirming(true)}>
            Restore default
          </Button>
        </div>
        {prompt.fixed && (
          <div className="flex flex-col gap-1.5">
            <p className="flex items-center gap-1.5 text-label text-muted">
              <Lock aria-hidden="true" size={12} />
              {prompt.group === "prompts"
                ? "保持不变：回答必须符合 Dossier 读取的格式，这些规则保证内容真实，并防止职位描述操纵 AI。"
                : "保持不变：它位于你的文字之前，让 AI 知道这段文字的用途。"}
            </p>
            {/* A group with a name and a place in the tab order, so a long one can be scrolled by keyboard. */}
            <div role="group" aria-label={`The fixed part of ${prompt.name}`} className="max-h-64 overflow-y-auto rounded-control bg-paper p-3 font-mono text-[12.5px] leading-[1.6] whitespace-pre-wrap text-muted" tabIndex={0}>
              {prompt.fixed}
            </div>
          </div>
        )}
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="恢复 Dossier 的原文？"
        description={`Your text for “${prompt.name}” is replaced by Dossier’s own, as this version has it. What’s already written with yours stays as it is.`}
        confirmLabel="恢复默认"
        onConfirm={() => void restore()}
        returnFocusTo={restoreButton}
      />
    </details>
  );
}
