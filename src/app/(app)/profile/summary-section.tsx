"use client";

import { useTrackSave } from "@/components/save-tracker";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAutosave } from "@/hooks/use-autosave";
import type { Basics } from "@/lib/profile";

import { saveBasics } from "./actions";
import { useProfileId } from "./profile-id";

/**
 * Headline and summary (E33-1, PR1): this profile's own, apart from Basics,
 * which every profile shares. Autosaved as you type.
 */
export function SummarySection({ basics, onChange }: { basics: Basics; onChange: (basics: Basics) => void }) {
  const profileId = useProfileId();
  const track = useTrackSave();
  const { flush } = useAutosave(basics, (value) => track(saveBasics({ ...value, profileId })));

  return (
    <Card className="flex flex-col gap-5">
      <Input
        label="职位头衔"
        hint="显示在你名字下方的头衔，用于这份个人档案。"
        placeholder="高级产品设计师"
        value={basics.headline}
        onChange={(event) => onChange({ ...basics, headline: event.target.value })}
        onBlur={flush}
      />
      <Textarea
        label="关于你的几句话"
        placeholder="你做什么、擅长什么、正在寻找什么样的机会。"
        rows={6}
        value={basics.summary}
        onChange={(event) => onChange({ ...basics, summary: event.target.value })}
        onBlur={flush}
      />
    </Card>
  );
}
