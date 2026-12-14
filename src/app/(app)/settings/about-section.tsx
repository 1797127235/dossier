"use client";

import Link from "next/link";
import { useState } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Toggle } from "@/components/ui/toggle";
import { UPGRADE_GUIDE_URL, type Release } from "@/lib/releases";

import { chooseUsagePing } from "../actions";
import { USAGE_PING_PRIVACY_URL } from "../usage-ping-dialog";
import { checkUpdates, updateSettings } from "./actions";
import { SettingsSectionIntro } from "./settings-screen";

export type AboutFacts = { label: string; value: string }[];

/** The update check as the server sees it. */
export type UpdatesView = {
  /** "Check for updates daily". */
  daily: boolean;
  /** A newer release than this one, if a check has found one. */
  available: Release | null;
};

/** The usage ping as the server sees it (#172). */
export type UsagePingView = {
  host: string;
  /** Whether it's wanted; null until someone answers. */
  choice: "on" | "off" | null;
  /** Who decided: DOSSIER_TELEMETRY, or an answer in the app. */
  source: "env" | "app" | null;
  /** The install ID it sends, once the first ping has made one. */
  id: string | null;
  /** Development servers never send it. */
  production: boolean;
};

type Check = { status: "idle" } | { status: "checking" } | { status: "latest" } | ({ status: "newer" } & Release) | { status: "unknown" };

const LINK = "font-medium text-ink underline underline-offset-2";

/**
 * Settings → About (E10-9, SET-12): facts about this install, and the update
 * check: daily while it's on, and whenever asked.
 */
export function AboutSection({ facts, usagePing, updates }: { facts: AboutFacts; usagePing: UsagePingView; updates: UpdatesView }) {
  const [check, setCheck] = useState<Check>(updates.available ? { status: "newer", ...updates.available } : { status: "idle" });
  const [daily, setDaily] = useState(updates.daily);
  const [pinging, setPinging] = useState(usagePing.choice === "on");
  const [answered, setAnswered] = useState(usagePing.choice !== null);
  const track = useTrackSave();

  // Withdrawing is as easy as agreeing (GDPR Art. 7(3)); a no forgets the install ID.
  const switchPing = (on: boolean) => {
    const before = { pinging, answered };
    setPinging(on);
    setAnswered(true);
    void track(chooseUsagePing({ send: on })).then((result) => {
      if (!result.ok) {
        setPinging(before.pinging);
        setAnswered(before.answered);
        toast(result.error);
      }
    });
  };
  const fromEnv = usagePing.source === "env";
  const pingDescription = !usagePing.production
    ? "开发服务器从不发送。"
    : fromEnv
      ? `Set with DOSSIER_TELEMETRY=${usagePing.choice} on the server, which decides while it's set. Change it there.`
      : pinging
        ? `On. Once on each day Dossier is used, the server sends ${usagePing.host} ${usagePing.id ? `this install's ID (${usagePing.id})` : "this install's ID, made with the first ping,"} and the version number. Nothing else.`
        : answered
          ? "已关闭。不会发送任何内容，本安装的 ID 也会被遗忘。"
          : "尚未选择，因此不会发送。";

  const run = async () => {
    setCheck({ status: "checking" });
    const result = await checkUpdates({});
    setCheck(result.ok ? result.data : { status: "unknown" });
  };

  const switchDaily = (on: boolean) => {
    setDaily(on);
    void track(updateSettings({ updateCheck: on })).then((result) => {
      if (!result.ok) {
        setDaily(!on);
        toast(result.error);
      }
    });
  };

  return (
    <>
      <SettingsSectionIntro title="关于本安装">免费开源。无需账号，无需订阅。</SettingsSectionIntro>
      <Card padding="none" className="px-7 py-2">
        <dl>
          {facts.map(({ label, value }) => (
            <div key={label} className="flex justify-between gap-4 border-t border-line py-3.5 text-sm first:border-t-0">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-mono text-[13px] [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      <Card padding="none" className="flex flex-wrap items-center justify-between gap-3 px-7 py-4">
        <div className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">设置向导</span>
          <span className="text-meta text-muted">逐步引导你完成 AI、职位搜索、评分、Gmail 和日历以及个人资料的设置。</span>
        </div>
        <Link href="/welcome?step=start" className={buttonClassName("secondary", "sm")}>
          Open the setup guide
        </Link>
      </Card>
      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="发送每日使用统计"
          description={pingDescription}
          checked={usagePing.production && (fromEnv ? usagePing.choice === "on" : pinging)}
          disabled={!usagePing.production || fromEnv}
          onCheckedChange={switchPing}
        />
      </Card>
      <Card padding="none" className="px-7 py-4">
        <Toggle
          label="每天检查更新"
          description={
            daily
              ? "在使用 Dossier 的每一天，服务器会向 GitHub 查询最新版本；有新版本时侧边栏会提示。"
              : "已关闭。只有你点击「检查更新」时，Dossier 才会检查。"
          }
          checked={daily}
          onCheckedChange={switchDaily}
        />
      </Card>
      <div className="flex flex-wrap items-center gap-3.5">
        <Button variant="secondary" aria-disabled={check.status === "checking" || undefined} onClick={() => check.status !== "checking" && void run()}>
          {check.status === "checking" ? "检查中…" : "检查更新"}
        </Button>
        <p role="status" className="text-control text-muted">
          {check.status === "latest" && "你已经在使用最新版本。"}
          {check.status === "unknown" && "暂时无法检查更新。"}
          {check.status === "newer" && (
            <>
              Version {check.version} is available.{" "}
              <a href={check.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                See what&apos;s new{" "}
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              {" · "}
              <a href={UPGRADE_GUIDE_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
                How to update{" "}
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </>
          )}
        </p>
      </div>
      <p className="text-meta text-muted">检查更新只会向 GitHub 查询最新版本，不会发送关于你或本安装的任何信息。</p>
      <p className="text-meta text-muted">
        The usage ping only goes once you agree. It tells the Dossier project&apos;s maintainer, on the project&apos;s own server, how many installs are in use and how often. The ID is random and says nothing about you, and what&apos;s kept is deleted after a year. To have the rows already kept for this install removed sooner, note its ID, switch the ping off, and send the ID to{" "}
        <a href="mailto:dossier.app@pm.me" className={LINK}>
          dossier.app@pm.me
        </a>
        ; you get a confirmation once they&apos;re gone.{" "}
        <a href={USAGE_PING_PRIVACY_URL} target="_blank" rel="noopener noreferrer" className={LINK}>
          More in Privacy <span className="sr-only">(opens in a new tab)</span>
        </a>
      </p>
    </>
  );
}
