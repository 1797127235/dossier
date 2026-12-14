"use client";

import { useState } from "react";

import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { setupHref } from "@/lib/setup-guide";
import { GOOGLE_HELP, GOOGLE_STEPS } from "@/lib/setup/google";

import { CALLBACK_MESSAGES, ClientCard, type GoogleClientView, type GoogleConnectionView } from "../../(app)/settings/google-section";
import { InstructionList } from "./instruction-list";

const CONNECT = `/api/google/connect?return=${encodeURIComponent(setupHref("google"))}`;

/**
 * The guide's Gmail and Calendar step (E21-5): what it does, an address
 * Google won't take spotted first, Google Cloud's steps with the redirect
 * address to copy, the client saved right there, and Connect, which comes
 * back here.
 */
export function GoogleStep({
  connection,
  client,
  redirectUri,
  addressProblem,
  outcome,
}: {
  connection: GoogleConnectionView;
  client: GoogleClientView;
  redirectUri: string;
  addressProblem: "http" | "ip" | null;
  /** What came back from Google's consent page, if anything. */
  outcome: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopied(true);
    } catch {
      toast("复制失败。请选中地址自行复制。");
    }
  };
  const message = outcome ? CALLBACK_MESSAGES[outcome] : null;

  if (connection.status === "connected") {
    return (
      <Card className="flex flex-col gap-2">
        <p className="text-sm">
          已连接 <strong className="font-medium">{connection.email}</strong>。你可以在 设置 → Google 中选择 Dossier 读取哪些内容以及你的工作时间。
        </p>
        <p className="text-meta text-muted">修改 Google 密码会断开 Dossier：届时请到 设置 → Google 重新连接。</p>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {message && (
        <p role="status" className="rounded-card bg-warning-surface px-4 py-3 text-sm font-medium text-warning">
          {message}
        </p>
      )}
      {addressProblem ? (
        <Card className="flex flex-col gap-2 text-sm">
          <p className="font-medium">Google 目前还不接受这个服务器的地址。</p>
          <p className="text-pretty text-muted">
            {addressProblem === "ip"
              ? "Google 需要域名，例如 jobs.example.com，而不是 192.168.1.20 这样的数字地址。"
              : "除非是 localhost，否则 Google 需要以 https:// 开头的地址。"}{" "}
            Dossier 当前地址是 <span className="font-mono text-[13px] [overflow-wrap:anywhere]">{new URL(redirectUri).origin}</span>。请为它配置带 https 的域名（wiki 的安装指南有说明），或暂时跳过这一步。
          </p>
          <a href={GOOGLE_HELP} target="_blank" rel="noopener noreferrer" className="self-start font-medium text-ink underline underline-offset-2">
            在 wiki 上获取更多帮助 <span className="sr-only">（在新标签页打开）</span>
          </a>
        </Card>
      ) : (
        <Card className="flex flex-col gap-6">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[140px_1fr]">
            <dt className="font-medium">费用</dt>
            <dd className="text-pretty text-muted">免费。Google Cloud 可能会为其他服务询问账单信息；Gmail 和日历不需要。</dd>
            <dt className="font-medium">你的数据</dt>
            <dd className="text-pretty text-muted">
              你的邮件和日历保留在 Google。Dossier 会读取申请回复，你选择的 AI 会读取它们来起草答复。除非你点击发送，否则不会发出任何内容。
            </dd>
          </dl>
          <InstructionList steps={GOOGLE_STEPS} label="正在设置 Google" />
          <div className="flex flex-col gap-2">
            <span className="text-label font-medium">第 6 步要粘贴的地址</span>
            <div className="flex flex-wrap items-center gap-2">
              <code className="rounded-control border border-line-field bg-input px-3 py-2 font-mono text-label [overflow-wrap:anywhere]">{redirectUri}</code>
              <Button variant="secondary" size="sm" onClick={() => void copy()}>
                {copied ? "已复制" : "复制"}
              </Button>
            </div>
            <p className="text-label text-muted">如果 Google 提示 redirect_uri_mismatch，请等几分钟再试：新地址可能需要一些时间才能生效。</p>
          </div>
          <ClientCard initial={client} connected={false} />
          <div className="flex flex-wrap items-center gap-3">
            {connection.status === "not-configured" ? (
              <Button aria-disabled title="请先保存客户端 ID 和密钥">
                连接 Google
              </Button>
            ) : (
              <a href={CONNECT} className={buttonClassName("primary", "md", "hover:text-on-primary")}>
                连接 Google
              </a>
            )}
            <a href={GOOGLE_HELP} target="_blank" rel="noopener noreferrer" className="text-meta text-muted underline underline-offset-2 hover:text-ink">
              在 wiki 上获取更多帮助 <span className="sr-only">（在新标签页打开）</span>
            </a>
          </div>
        </Card>
      )}
    </div>
  );
}
