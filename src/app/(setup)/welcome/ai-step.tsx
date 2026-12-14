"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { toastResult } from "@/components/toast";
import type { AiErrorKind } from "@/lib/ai/errors";
import { AI_CHOICES, AI_PRIORITIES, aiChoice, type AiChoice, type AiChoiceId, type AiPriority } from "@/lib/setup/ai-choices";

import { saveAiProvider } from "../../(app)/settings/actions";
import { connectAi, findLocalAi } from "./actions";
import { ChoiceCards } from "./choice-cards";
import { InstructionList } from "./instruction-list";

/** What the step starts from: the AI in effect, if it works. */
export type AiStepView = { usable: boolean; name: string; model: string; choice: AiChoiceId | null; fromEnv: boolean };

type Status =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "connected"; model: string; seconds: number }
  | { state: "failed"; kind: AiErrorKind; message: string }
  | { state: "found"; baseUrl: string; models: string[]; model: string | null }
  | { state: "missing" };

/** What to try next after a failed check, in plain words. */
function hint(kind: AiErrorKind, choice: AiChoice): ReactNode {
  switch (kind) {
    case "auth":
      return `检查密钥是否完整复制，前后没有多余字符。如果仍然失败，重新创建一个密钥再粘贴。${choice.id === "anthropic" ? " Claude 的密钥需要工作区：默认的即可。" : ""}`;
    case "rate-limited":
      return "通常表示账户里还没有额度。充值后等一分钟，再试一次。";
    case "unreachable":
      return `Dossier 无法连接 ${choice.name}。确认服务器在线后重试。`;
    case "model":
      // The key is saved before the models are checked, so Settings lists what the account has (public PR 108).
      return (
        <>
          你的账户可能暂时还无法使用这些模型：新账户有时需要等一会儿，请稍后再试。或者到{" "}
          <Link href="/settings?section=ai" className="font-medium underline underline-offset-2">
            设置 → AI 提供商
          </Link>
          选择一个账户可用的模型，密钥已经保存在那里。
        </>
      );
    default:
      return null;
  }
}

/**
 * The guide's AI step (E21-2): what matters most, then one or two choices
 * for it, then that choice's steps, its key and a check that says in plain
 * words what went wrong. Local ones are found on this computer instead.
 */
export function AiStep({ current }: { current: AiStepView }) {
  const router = useRouter();
  const [changing, setChanging] = useState(!current.usable);
  const [priority, setPriority] = useState<AiPriority | null>(current.choice ? aiChoice(current.choice).priority : null);
  const [choiceId, setChoiceId] = useState<AiChoiceId | null>(current.choice);
  const choices = AI_CHOICES.filter((choice) => choice.priority === priority);

  if (!changing) {
    return (
      <Card className="flex flex-col items-start gap-3">
        <p className="text-sm">
          Dossier 已在用 <strong className="font-medium">{current.name}</strong> 撰写
          {current.model && (
            <>
              ，使用 <span className="font-mono text-[13px]">{current.model}</span>
            </>
          )}
          。{current.fromEnv && " 它由服务器上的 DOSSIER_AI_PROVIDER 指定。"}
        </p>
        <Button variant="secondary" size="sm" onClick={() => setChanging(true)}>
          换一个
        </Button>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-lead font-medium">你最看重什么？</h2>
        <ChoiceCards
          label="你最看重什么？"
          options={AI_PRIORITIES}
          value={priority}
          onChange={(next) => {
            setPriority(next);
            setChoiceId(AI_CHOICES.find((choice) => choice.priority === next)?.id ?? null);
          }}
        />
      </section>

      {priority && (
        <section className="flex flex-col gap-3">
          <h2 className="text-lead font-medium">选择一个</h2>
          <ChoiceCards
            label="选择一个 AI"
            options={choices.map((choice) => ({ value: choice.id, name: choice.name, description: choice.about }))}
            value={choiceId}
            onChange={setChoiceId}
          />
          {priority === "other" && (
            <p className="text-sm text-muted">
              有自己的 AI 服务器，或其他公司的地址？请到{" "}
              <Link href="/settings?section=ai" className="font-medium text-ink underline underline-offset-2">
                设置 → AI 提供商
              </Link>
              填写。
            </p>
          )}
        </section>
      )}

      {choiceId && <ChoicePanel key={choiceId} choice={aiChoice(choiceId)} onConnected={() => router.refresh()} />}
    </div>
  );
}

function ChoicePanel({ choice, onConnected }: { choice: AiChoice; onConnected: () => void }) {
  const [key, setKey] = useState("");
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const local = choice.key === null;

  const check = async () => {
    setStatus({ state: "checking" });
    if (local) {
      const result = toastResult(await findLocalAi({ choice: choice.id as "lmstudio" | "ollama" }));
      if (!result.ok) return setStatus({ state: "idle" });
      setStatus(result.data.found ? { state: "found", ...result.data } : { state: "missing" });
      if (result.data.found && result.data.model) onConnected();
      return;
    }
    const result = toastResult(await connectAi({ choice: choice.id, key: key.trim() || undefined }));
    if (!result.ok) return setStatus({ state: "idle" });
    if (result.data.connected) {
      setKey("");
      setStatus({ state: "connected", model: result.data.model, seconds: result.data.seconds });
      onConnected();
    } else {
      setStatus({ state: "failed", kind: result.data.kind, message: result.data.message });
    }
  };

  const chooseModel = async (model: string) => {
    if (status.state !== "found") return;
    setStatus({ ...status, model });
    if (toastResult(await saveAiProvider({ provider: choice.provider, baseUrl: status.baseUrl, model })).ok) onConnected();
  };

  return (
    <Card className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-serif text-section">{choice.name}</h2>
        <p className="text-sm text-muted">{choice.about}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
        <dt className="font-medium">费用</dt>
        <dd className="text-pretty text-muted">{choice.cost}</dd>
        {choice.needs && (
          <>
            <dt className="font-medium">你的电脑</dt>
            <dd className="text-pretty text-muted">{choice.needs}</dd>
          </>
        )}
        <dt className="font-medium">你的数据</dt>
        <dd className="text-pretty text-muted">{choice.data}</dd>
      </dl>
      <InstructionList steps={choice.steps} label={`正在设置 ${choice.name}`} />

      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (status.state !== "checking") void check();
        }}
      >
        {choice.key && (
          <Input
            label={choice.key.label}
            type="password"
            autoComplete="off"
            placeholder={choice.key.startsWith ? `以 ${choice.key.startsWith} 开头` : "粘贴到这里"}
            hint="加密存储在你的服务器上，之后不再显示。"
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
        )}
        <Button type="submit" className="self-start" aria-disabled={status.state === "checking" || undefined}>
          {status.state === "checking" ? (local ? "查找中…" : "检查中…") : local ? `查找 ${choice.name}` : "检查"}
        </Button>
      </form>

      <div role="status" className="text-sm empty:hidden">
        {status.state === "connected" && (
          <p className="text-success">
            连接成功：{choice.name} 在 {status.seconds} 秒内响应，使用 <span className="font-mono text-[13px]">{status.model}</span>。
          </p>
        )}
        {status.state === "failed" && (
          <div className="flex flex-col gap-1.5 rounded-card bg-warning-surface px-4 py-3 text-warning">
            <p className="font-medium">{status.message}</p>
            {hint(status.kind, choice) && <p>{hint(status.kind, choice)}</p>}
          </div>
        )}
        {status.state === "missing" && (
          <div className="flex flex-col gap-1.5 rounded-card bg-warning-surface px-4 py-3 text-warning">
            <p className="font-medium">Dossier 找不到 {choice.name}。</p>
            <p>
              确认它正在运行{choice.id === "lmstudio" ? "，并已在 Developer 标签中开启服务器" : ""}，然后重试。如果 Dossier 运行在服务器而不是这台电脑上，它无法在这里访问 {choice.name}：请选择其他方案，或查看 wiki 了解如何在服务器上运行模型。
            </p>
          </div>
        )}
        {status.state === "found" &&
          (status.models.length === 0 ? (
            <p className="rounded-card bg-warning-surface px-4 py-3 text-warning">
              找到了 {choice.name}，但还没有模型。下载一个模型后再次点击查找。
            </p>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-success">找到了 {choice.name}。Dossier 将使用下方模型撰写。</p>
              <Select label="模型" value={status.model ?? ""} onChange={(event) => void chooseModel(event.target.value)} className="max-w-[420px]">
                {status.models.map((model) => (
                  <option key={model} value={model}>
                    {model}
                  </option>
                ))}
              </Select>
            </div>
          ))}
      </div>

      <a href={choice.help} target="_blank" rel="noopener noreferrer" className="self-start text-meta text-muted underline underline-offset-2 hover:text-ink">
        在 wiki 上获取更多帮助 <span className="sr-only">（在新标签页打开）</span>
      </a>
    </Card>
  );
}
