"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Toggle } from "@/components/ui/toggle";
import { checkInbox, disconnectGoogleAccount, saveGoogleClient, saveGoogleSettings } from "@/lib/google/actions";
import { cn } from "@/lib/cn";

import { SettingsSectionIntro } from "./settings-screen";

export type GoogleSettings = {
  gmailRead: boolean;
  gmailScope: "known" | "all";
  gmailInterval: number;
  calendarAvailability: boolean;
  calendarEvents: boolean;
  calendarId: string;
  workDays: number[];
  workStart: string;
  workEnd: string;
  workTimeZone: string | null;
  slotMinutes: number;
  bufferMinutes: number;
};

/** Where each part of the OAuth client comes from; the secret itself never reaches the browser. */
export type GoogleClientView = {
  id: string;
  idState: "set" | "env" | "none" | "unreadable";
  secretState: "set" | "env" | "none" | "unreadable";
};

export type GoogleConnectionView =
  | { status: "not-configured" }
  | { status: "disconnected" }
  | {
      status: "connected";
      email: string;
      canSend: boolean;
      canRead: boolean;
      canUseCalendar: boolean;
      lastSync: string | null;
      syncProblem: string | null;
      signInProblem: string | null;
    };

const DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
const INTERVALS = [5, 10, 15, 30, 60];
const LENGTHS = [15, 30, 45, 60, 90];
const BUFFERS = [0, 10, 15, 30];

/** What came back from Google's consent page, as a message. */
export const CALLBACK_MESSAGES: Record<string, string> = {
  connected: "已连接 Google。",
  denied: "未授权 Google，未做任何更改。",
  expired: "操作超时或不是从这里发起。请重新连接。",
  rejected: "Google 拒绝了登录。请检查下方的客户端 ID 和密钥。",
  failed: "连接 Google 失败。请重试。",
  "not-configured": "此服务器尚未设置 Google。请查看下方步骤。",
};

/**
 * Settings → Google (E15-1): connect Gmail and Calendar, choose what Dossier
 * reads, and set the working hours that interview times are offered in.
 * Every field saves on its own. Nothing is ever sent without asking.
 */
export function GoogleSection({
  connection,
  client,
  initial,
  browserTimeZone,
  redirectUri,
  inDesktopApp = false,
}: {
  connection: GoogleConnectionView;
  client: GoogleClientView;
  initial: GoogleSettings;
  browserTimeZone: string | null;
  /** The address to register in Google Cloud. */
  redirectUri: string;
  /** On this computer, in the desktop app: Google's sign-in opens in the browser, signed in by the app (#327). */
  inDesktopApp?: boolean;
}) {
  const track = useTrackSave();
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [timeZone, setTimeZone] = useState(initial.workTimeZone ?? "");
  const [calendarId, setCalendarId] = useState(initial.calendarId);
  const [confirming, setConfirming] = useState(false);
  const [checking, startChecking] = useTransition();

  const change = (next: Partial<GoogleSettings>) => {
    const previous = settings;
    setSettings({ ...settings, ...next });
    void track(saveGoogleSettings(next as Parameters<typeof saveGoogleSettings>[0])).then((result) => {
      if (!toastResult(result).ok) setSettings(previous);
    });
  };

  const toggleDay = (day: number) =>
    change({ workDays: settings.workDays.includes(day) ? settings.workDays.filter((entry) => entry !== day) : [...settings.workDays, day].sort((a, b) => a - b) });

  const disconnect = async () => {
    if (toastResult(await disconnectGoogleAccount({})).ok) router.refresh();
  };

  const checkNow = () =>
    startChecking(async () => {
      toastResult(await checkInbox({}));
      router.refresh();
    });

  if (connection.status === "not-configured") return <SetupSteps redirectUri={redirectUri} client={client} />;

  return (
    <>
      <SettingsSectionIntro title="Google">
        Send applications from your Gmail, see employers&apos; replies next to each application, and offer interview times from your
        calendar. Dossier always asks before it sends anything.
      </SettingsSectionIntro>

      <Card className="flex flex-col gap-4">
        {connection.status === "connected" ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p role="status" className="flex items-center gap-2 text-control">
                <span aria-hidden className="size-2 flex-none rounded-full bg-success" />
                Connected as <span className="font-medium">{connection.email}</span>
              </p>
              <Button variant="danger-outline" size="sm" onClick={() => setConfirming(true)}>
                Disconnect
              </Button>
            </div>
            {connection.signInProblem && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line px-4 py-3">
                <p role="alert" className="text-control text-error">
                  {connection.signInProblem} Until then, Dossier doesn&apos;t check your mail or calendar.
                </p>
                <a href="/api/google/connect" className={buttonClassName("secondary", "sm")}>
                  Connect again
                </a>
              </div>
            )}
            <ul className="flex flex-col gap-1.5 text-meta text-muted">
              <Permission granted={connection.canSend} group="send" label="用你的邮箱发送邮件" />
              <Permission granted={connection.canRead} group="read" label="读取你的邮件，找出申请相关的回复" />
              <Permission granted={connection.canUseCalendar} group="calendar" label="查看空闲时间，并把面试加入日历" />
            </ul>
          </>
        ) : (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-muted">
              You&apos;ll sign in on Google&apos;s own page and choose what Dossier may do. Tokens are stored encrypted on your server and
              never leave it, except to talk to Google.
            </p>
            <a href="/api/google/connect" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
              Connect Google account
            </a>
            {inDesktopApp && (
              <p className="flex flex-wrap items-center gap-x-2 text-meta text-muted">
                Google&apos;s sign-in opens in your browser. Once it says Connected, come back here.
                <button type="button" className="underline underline-offset-2 hover:text-ink" onClick={() => router.refresh()}>
                  Check again
                </button>
              </p>
            )}
          </div>
        )}
      </Card>

      {connection.status === "connected" && (
        <>
          <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-5">
            <Toggle
              className="py-4"
              label="读取回复"
              description="检查 Gmail 中雇主的回复，关联到对应申请，并让 AI 阅读。"
              checked={settings.gmailRead}
              disabled={!connection.canRead}
              onCheckedChange={(gmailRead) => change({ gmailRead })}
            />
            {settings.gmailRead && connection.canRead && (
              <div className="flex flex-col gap-4 border-t border-line pt-4">
                <div className="flex flex-col gap-[7px]">
                  <span id="gmail-scope" className="text-label text-muted">
                    Which mail
                  </span>
                  <SegmentedControl<"known" | "all">
                    aria-labelledby="gmail-scope"
                    size="sm"
                    options={[
                      { value: "known", label: "我发起的邮件串和公司域名" },
                      { value: "all", label: "所有新邮件" },
                    ]}
                    value={settings.gmailScope}
                    onValueChange={(gmailScope) => change({ gmailScope })}
                  />
                  <p className="text-meta text-muted">
                    {settings.gmailScope === "known"
                      ? "只保留与申请匹配的邮件并发送给 AI。"
                      : "与申请不匹配的邮件会留在「需要查看」中。使用托管 AI 时，会发送给提供商读取。"}
                  </p>
                </div>
                <div className="flex flex-wrap items-end gap-4">
                  <Select
                    label="检查间隔"
                    className="w-40"
                    value={settings.gmailInterval}
                    onChange={(event) => change({ gmailInterval: Number(event.target.value) })}
                  >
                    {INTERVALS.map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} minutes
                      </option>
                    ))}
                  </Select>
                  <Button variant="secondary" onClick={checkNow} disabled={checking}>
                    {checking ? "检查中…" : "立即检查"}
                  </Button>
                  <p role="status" className={cn("flex items-center gap-2 pb-2 text-control", connection.syncProblem ? "text-error" : "text-muted")}>
                    {connection.syncProblem ?? (connection.lastSync ? `上次检查：${connection.lastSync}` : "尚未检查")}
                  </p>
                </div>
              </div>
            )}
          </Card>

          <Card padding="none" className="flex flex-col px-7 pt-1.5 pb-6">
            <Toggle
              className="py-4"
              label="根据我的日历提供时间"
              description="雇主约见面时，起草的回复会提供你有空的时间。"
              checked={settings.calendarAvailability}
              disabled={!connection.canUseCalendar}
              onCheckedChange={(calendarAvailability) => change({ calendarAvailability })}
            />
            <Toggle
              className="border-t border-line py-4"
              label="把面试加入我的日历"
              description="时间确定后，将面试加入日历并附上申请链接，同时保持同步：在这里或 Google 中修改时间，两边都会更新。"
              checked={settings.calendarEvents}
              disabled={!connection.canUseCalendar}
              onCheckedChange={(calendarEvents) => change({ calendarEvents })}
            />
            <div className="grid gap-x-[18px] gap-y-5 border-t border-line pt-5 sm:grid-cols-2">
              <div className="flex flex-col gap-[7px] sm:col-span-2">
                <span id="work-days" className="text-label text-muted">
                  Working days
                </span>
                <div role="group" aria-labelledby="work-days" className="flex flex-wrap gap-1.5">
                  {DAYS.map((label, index) => {
                    const on = settings.workDays.includes(index + 1);
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleDay(index + 1)}
                        className={cn(
                          "min-w-12 rounded-control border px-2.5 py-1.5 text-control",
                          on ? "border-primary bg-selected font-medium text-ink" : "border-line-field bg-input text-muted hover:border-line-strong",
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Input label="从" type="time" value={settings.workStart} onChange={(event) => event.target.value && change({ workStart: event.target.value })} />
              <Input label="到" type="time" value={settings.workEnd} onChange={(event) => event.target.value && change({ workEnd: event.target.value })} />
              <Select label="面试时长" value={settings.slotMinutes} onChange={(event) => change({ slotMinutes: Number(event.target.value) })}>
                {LENGTHS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </Select>
              <Select label="会议前后留出空档" value={settings.bufferMinutes} onChange={(event) => change({ bufferMinutes: Number(event.target.value) })}>
                {BUFFERS.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes === 0 ? "不留空档" : `${minutes} 分钟`}
                  </option>
                ))}
              </Select>
              <Input
                label="时区"
                placeholder={browserTimeZone ?? "Europe/Berlin"}
                hint={browserTimeZone ? `留空则使用浏览器时区：${browserTimeZone}` : "留空则使用浏览器时区"}
                value={timeZone}
                spellCheck={false}
                onChange={(event) => setTimeZone(event.target.value)}
                onBlur={() => timeZone.trim() !== (settings.workTimeZone ?? "") && change({ workTimeZone: timeZone.trim() || null })}
              />
              <Input
                label="日历"
                hint="primary is your main calendar; or a calendar's ID from Google Calendar's settings"
                value={calendarId}
                spellCheck={false}
                onChange={(event) => setCalendarId(event.target.value)}
                onBlur={() => calendarId.trim() && calendarId.trim() !== settings.calendarId && change({ calendarId: calendarId.trim() })}
              />
            </div>
          </Card>
        </>
      )}

      <ClientCard initial={client} connected={connection.status === "connected"} />

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="断开 Google？"
        description="Dossier 的访问权限会在 Google 处撤销。已存在于 Dossier 的邮件会保留；在重新连接之前不会收到新邮件。"
        confirmLabel="断开连接"
        onConfirm={() => void disconnect()}
      />
    </>
  );
}

/** A permission and, while it's missing, the link to allow it. */
function Permission({ granted, group, label }: { granted: boolean; group: string; label: string }) {
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span aria-hidden className={cn("size-1.5 flex-none rounded-full", granted ? "bg-success" : "bg-faint")} />
      <span className={cn(granted && "text-ink")}>{label}</span>
      {!granted && (
        <a href={`/api/google/connect?scopes=${group}`} className="underline underline-offset-3">
          Allow
        </a>
      )}
      <span className="sr-only">{granted ? "(allowed)" : "(not allowed)"}</span>
    </li>
  );
}

/** Before the server has a Google client: how to make one. */
function SetupSteps({ redirectUri, client }: { redirectUri: string; client: GoogleClientView }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      toast("已复制重定向 URI。");
    } catch {
      toast("复制没有成功。请手动选中复制。");
    }
  };
  return (
    <>
      <SettingsSectionIntro title="Google">
        连接 Gmail 和 Google 日历，以便发送申请、读取回复并提供面试时间。首先，为这台服务器配置一个 Google OAuth 客户端。
      </SettingsSectionIntro>
      <Card className="flex flex-col gap-4 text-sm">
        <ol className="flex list-decimal flex-col gap-2.5 pl-5">
          <li>
            在 <span className="font-medium">Google Cloud Console</span> 中创建项目，并启用{" "}
            <span className="font-medium">Gmail API</span> 和 <span className="font-medium">Google Calendar API</span>。
          </li>
          <li>
            将 <span className="font-medium">OAuth 同意屏幕</span>设为外部，把自己添加为测试用户，然后{" "}
            <span className="font-medium">发布</span>应用（生产状态）。未发布时，Google 会在 7 天后停止访问。
          </li>
          <li>
            创建一个类型为 Web 应用的 <span className="font-medium">OAuth 客户端 ID</span>，并添加以下授权重定向 URI：
            <span className="mt-1.5 flex items-center gap-2">
              <code className="rounded-control border border-line-field bg-input px-2 py-1 font-mono text-label [overflow-wrap:anywhere]">
                {redirectUri}
              </code>
              <Button variant="text" size="sm" onClick={() => void copy()}>
                复制
              </Button>
            </span>
          </li>
          <li>在下方粘贴客户端的 ID 和密钥。</li>
        </ol>
      </Card>
      <ClientCard initial={client} connected={false} />
    </>
  );
}

const SECRET_PLACEHOLDER: Record<GoogleClientView["secretState"], string> = {
  set: "已保存 · 输入新密钥可替换",
  env: "正在使用 DOSSIER_GOOGLE_CLIENT_SECRET · 输入密钥可保存到此处",
  none: "已加密存储在你的服务器上",
  unreadable: "已加密存储在你的服务器上",
};

/**
 * The OAuth client: its ID, and a write-only secret, each saved when you
 * leave its field. Saved here, they override the DOSSIER_GOOGLE_CLIENT_*
 * variables. A different client ID disconnects the account.
 */
export function ClientCard({ initial, connected }: { initial: GoogleClientView; connected: boolean }) {
  const track = useTrackSave();
  const router = useRouter();
  const [view, setView] = useState(initial);
  const [id, setId] = useState(initial.id);
  const [secret, setSecret] = useState("");

  const save = async (change: Parameters<typeof saveGoogleClient>[0]) => {
    const result = toastResult(await track(saveGoogleClient(change)));
    if (!result.ok) return false;
    setView(result.data);
    setId(result.data.id);
    router.refresh();
    return true;
  };

  const saveId = () => {
    if (id.trim() === view.id) return;
    void save({ id });
  };
  const saveSecret = async () => {
    if (!secret.trim()) return;
    if (await save({ secret: { action: "set", value: secret } })) setSecret("");
  };

  return (
    <Card className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-control font-medium">OAuth 客户端</h3>
        <p className="text-meta text-muted">
          {connected ? "修改客户端 ID 会断开 Google 账号，需要重新连接。" : "保存在这台服务器上，无需重启。"}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-x-[18px] gap-y-5 sm:grid-cols-2">
        <Input
          label="客户端 ID"
          value={id}
          placeholder={view.idState === "env" ? "Using DOSSIER_GOOGLE_CLIENT_ID" : "…apps.googleusercontent.com"}
          hint={view.idState === "env" ? "From DOSSIER_GOOGLE_CLIENT_ID · type one to save it here" : undefined}
          spellCheck={false}
          autoComplete="off"
          inputClassName="font-mono text-[13.5px]"
          onChange={(event) => setId(event.target.value)}
          onBlur={saveId}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              saveId();
            }
          }}
        />
        <div className="flex flex-col gap-2.5">
          <Input
            label="Client secret"
            type="password"
            autoComplete="off"
            value={secret}
            placeholder={SECRET_PLACEHOLDER[view.secretState]}
            error={view.secretState === "unreadable" ? "The saved secret can't be read, probably since DOSSIER_SECRET changed. Enter it again." : undefined}
            onChange={(event) => setSecret(event.target.value)}
            onBlur={() => void saveSecret()}
            onKeyDown={(event) => {
              if (event.key === "Enter" && secret.trim()) {
                event.preventDefault();
                void saveSecret();
              }
            }}
          />
          {(view.secretState === "set" || view.secretState === "unreadable") && (
            <Button variant="text" size="sm" className="self-start" onClick={() => void save({ secret: { action: "clear" } })}>
              Remove saved secret
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
