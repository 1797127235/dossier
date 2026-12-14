"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { OPENROUTER_SCORING_MODEL, SCORER_INFO, SCORERS, type Scorer, type ScoringView } from "@/lib/scoring/scorers";
import { WIKI } from "@/lib/setup/instructions";

import { saveOpenRouterScoringModel, saveScorer, saveScoringKey, testScoringModel } from "../../(app)/settings/actions";
import { ChoiceCards } from "./choice-cards";
import { InstructionList } from "./instruction-list";

type Status = { state: "idle" } | { state: "checking" } | { state: "connected" } | { state: "failed"; message: string };

const OPTIONS: readonly { value: Scorer; name: string; description: string; tag: string }[] = SCORERS.map((scorer) =>
  scorer === "AI"
    ? { value: scorer, name: "你的 AI", description: "你选择的 AI 会为每个职位评分，并用自己的话说明为什么合适。无需额外设置。", tag: "推荐" }
    : { value: scorer, name: SCORER_INFO[scorer].name, description: SCORER_INFO[scorer].description, tag: SCORER_INFO[scorer].tag },
);

/**
 * The guide's scoring step (E21-4, E25-8): Score in Positions and the job
 * agent use your AI unless you choose another scoring model from the list,
 * which comes with its key steps and a check.
 */
export function ScoringStep({ initial }: { initial: ScoringView }) {
  const router = useRouter();
  const [scorer, setScorer] = useState<Scorer>(initial.scorer);
  const [key, setKey] = useState("");
  const [model, setModel] = useState(initial.openrouterModel === OPENROUTER_SCORING_MODEL ? "" : initial.openrouterModel);
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const info = SCORER_INFO[scorer];

  const choose = async (next: Scorer) => {
    setScorer(next);
    setKey("");
    setStatus({ state: "idle" });
    if (toastResult(await saveScorer({ scorer: next })).ok) router.refresh();
  };

  const check = async () => {
    setStatus({ state: "checking" });
    if (key.trim() && !toastResult(await saveScoringKey({ scorer, change: { action: "set", value: key } })).ok) return setStatus({ state: "idle" });
    if (scorer === "OPENROUTER" && !toastResult(await saveOpenRouterScoringModel({ model })).ok) return setStatus({ state: "idle" });
    const result = toastResult(await testScoringModel({ scorer }));
    if (!result.ok) return setStatus({ state: "idle" });
    if (!result.data.connected) return setStatus({ state: "failed", message: result.data.message });
    setKey("");
    setStatus({ state: "connected" });
    router.refresh();
  };

  return (
    <div className="flex flex-col gap-8">
      <ChoiceCards label="职位评分使用" options={OPTIONS} value={scorer} onChange={(next) => void choose(next)} />
      {info.key && info.setup && (
        <Card className="flex flex-col gap-6">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="font-medium">费用</dt>
            <dd className="text-pretty text-muted">{info.setup.cost}</dd>
            <dt className="font-medium">你的数据</dt>
            <dd className="text-pretty text-muted">{info.setup.data}</dd>
          </dl>
          <InstructionList label={`正在设置 ${info.name}`} steps={info.setup.steps} />
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (status.state !== "checking") void check();
            }}
          >
            <Input
              label={info.key.label}
              type="password"
              autoComplete="off"
              placeholder={initial.keys[scorer] === "set" ? "已保存 · 粘贴新密钥可替换" : "粘贴到这里"}
              hint="加密存储在你的服务器上，之后不再显示。"
              value={key}
              onChange={(event) => setKey(event.target.value)}
            />
            {scorer === "OPENROUTER" && (
              <Input
                label="模型"
                placeholder={OPENROUTER_SCORING_MODEL}
                hint={`一个以 JSON 回答的 OpenRouter 模型，填写其 id。留空则使用 ${OPENROUTER_SCORING_MODEL}，一个便宜且可用的模型。`}
                value={model}
                onChange={(event) => setModel(event.target.value)}
              />
            )}
            <Button type="submit" className="self-start" aria-disabled={status.state === "checking" || undefined}>
              {status.state === "checking" ? "检查中…" : "检查"}
            </Button>
          </form>
          <div role="status" className="text-sm empty:hidden">
            {status.state === "connected" && <p className="text-success">可用：{info.name} 已响应。</p>}
            {status.state === "failed" && <p className="rounded-card bg-warning-surface px-4 py-3 font-medium text-warning">{status.message}</p>}
          </div>
          <a href={`${WIKI}/Choosing-an-AI-provider#${info.setup.wikiAnchor}`} target="_blank" rel="noopener noreferrer" className="self-start text-meta text-muted underline underline-offset-2 hover:text-ink">
            在 wiki 上获取更多帮助 <span className="sr-only">（在新标签页打开）</span>
          </a>
        </Card>
      )}
    </div>
  );
}
