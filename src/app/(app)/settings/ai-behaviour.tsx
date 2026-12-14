"use client";

import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toastResult } from "@/components/toast";
import { Card } from "@/components/ui/card";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Toggle } from "@/components/ui/toggle";
import type { Creativity } from "@/generated/prisma/enums";

import { updateSettings } from "./actions";

type Behaviour = { creativity: Creativity; strict: boolean; showDiff: boolean; dailyNoteAi: boolean };

const CREATIVITY_OPTIONS: { value: Creativity; label: string }[] = [
  { value: "FAITHFUL", label: "忠实" },
  { value: "BALANCED", label: "均衡" },
  { value: "EXPRESSIVE", label: "生动" },
];

/**
 * How the AI writes (E10-2, SET-3 to SET-5), below the provider form. Each
 * control saves as it changes.
 */
export function AiBehaviour({ initial }: { initial: Behaviour }) {
  const track = useTrackSave();
  const [behaviour, setBehaviour] = useState(initial);

  const change = (next: Partial<Behaviour>) => {
    const previous = behaviour;
    setBehaviour({ ...behaviour, ...next });
    void track(updateSettings(next)).then((result) => {
      if (!toastResult(result).ok) setBehaviour(previous);
    });
  };

  return (
    <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-2.5">
      <div className="flex flex-wrap items-center gap-5 py-4">
        <div className="flex min-w-[220px] flex-1 flex-col gap-[3px]">
          <span id="creativity-label" className="text-field">
            Creativity
          </span>
          <p id="creativity-description" className="text-meta text-muted">
            Lower keeps drafts close to your own wording. Higher takes more liberties with phrasing, but never with facts.
          </p>
        </div>
        <SegmentedControl
          aria-labelledby="creativity-label"
          aria-describedby="creativity-description"
          size="sm"
          options={CREATIVITY_OPTIONS}
          value={behaviour.creativity}
          onValueChange={(creativity) => change({ creativity })}
        />
      </div>
      <div className="flex flex-col gap-2 border-t border-line py-4">
        <Toggle
          label="绝不编造经历"
          description="草稿只能使用你档案中的事实。如果职位要求你不具备的能力，会如实说明，而不是编造。"
          checked={behaviour.strict}
          onCheckedChange={(strict) => change({ strict })}
        />
        {!behaviour.strict && (
          <p role="status" className="rounded-control bg-warning-surface px-3 py-2 text-meta text-warning">
            Heads up: drafts may now stretch beyond your profile. Double-check before sending.
          </p>
        )}
      </div>
      <Toggle
        className="border-t border-line py-4"
        label="显示改动内容"
        description="每次起草后，列出相对于基础简历做了哪些定制。"
        checked={behaviour.showDiff}
        onCheckedChange={(showDiff) => change({ showDiff })}
      />
      <Toggle
        className="border-t border-line py-4"
        label="用 AI 撰写每日寄语"
        description="每天在仪表盘顶部显示一句简短温和的话，不会包含你的个人信息。关闭后由 Dossier 自行挑选。"
        checked={behaviour.dailyNoteAi}
        onCheckedChange={(dailyNoteAi) => change({ dailyNoteAi })}
      />
    </Card>
  );
}
