"use client";

import { useId, useState, type FormEvent } from "react";

import { useTrackSave } from "@/components/save-tracker";
import { toast, toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { DEFAULT_TOKEN_EXPIRY, TOKEN_EXPIRIES, TOKEN_NAME_MAX, type PersonalTokenView, type TokenExpiry } from "@/lib/connector/token-options";
import { copyText } from "@/lib/copy-text";

import { makePersonalToken, revokeToken } from "./actions";

const ACCESS = [
  { value: "write", label: "读写" },
  { value: "read", label: "只读" },
] as const;

const expiryValue = (days: TokenExpiry) => (days === null ? "none" : String(days));
/** The expiry an option's value stands for; null is "No expiry", so it isn't read as missing. */
function expiryOf(value: string): TokenExpiry {
  const option = TOKEN_EXPIRIES.find((entry) => expiryValue(entry.days) === value);
  return option ? option.days : DEFAULT_TOKEN_EXPIRY;
}

/**
 * Personal tokens in Settings → MCP connector (E38-6, public #104): for a
 * script, or an app that can't sign in the way Claude does. Each is named,
 * read-only or read-and-write, with an expiry. It's shown once, and Dossier
 * keeps only a hash of it (src/lib/connector/personal-tokens.ts).
 */
export function PersonalTokens({ initial }: { initial: PersonalTokenView[] }) {
  const track = useTrackSave();
  const accessId = useId();
  const [tokens, setTokens] = useState(initial);
  const [name, setName] = useState("");
  const [access, setAccess] = useState<"write" | "read">("write");
  const [expiry, setExpiry] = useState<TokenExpiry>(DEFAULT_TOKEN_EXPIRY);
  const [making, setMaking] = useState(false);
  // The token just made, shown until Done or the page is left.
  const [made, setMade] = useState<{ name: string; token: string } | null>(null);
  const [revoking, setRevoking] = useState<PersonalTokenView | null>(null);

  const make = async (event: FormEvent) => {
    event.preventDefault();
    if (making) return;
    setMaking(true);
    const result = toastResult(await track(makePersonalToken({ name, readOnly: access === "read", expiry })));
    setMaking(false);
    if (!result.ok) return;
    setTokens(result.data.tokens);
    setMade({ name: result.data.view.name, token: result.data.token });
    setName("");
  };

  const copy = async (token: string) => toast((await copyText(token)) ? "令牌已复制。" : "无法复制。请手动选中令牌复制。");

  const revoke = async (token: PersonalTokenView) => {
    const result = toastResult(await track(revokeToken({ id: token.id })));
    if (result.ok) setTokens(result.data.tokens);
  };

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <h3 className="text-control font-medium">个人令牌</h3>
        <p className="text-sm text-pretty text-muted">
          For a script, or an app that can&apos;t sign in the way Claude does. It sends the token to the address above with each request, as{" "}
          <code className="font-mono text-label">Authorization: Bearer</code> and the token. A read-only token can use only the tools that read. Each token is
          shown once, and Dossier keeps only a hash of it.
        </p>
      </div>

      {made && (
        <div role="status" className="flex flex-col gap-2 rounded-card bg-track px-4 py-3">
          <p className="text-sm font-medium">Copy the token for {made.name} now. It isn&apos;t shown again.</p>
          <div className="flex flex-wrap items-center gap-3">
            <code
              aria-label="新令牌"
              className="min-w-0 flex-1 rounded-control border border-line-input bg-input px-3 py-2 font-mono text-[13px] select-all [overflow-wrap:anywhere]"
            >
              {made.token}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void copy(made.token)}>
              Copy
            </Button>
            <Button variant="text" size="sm" onClick={() => setMade(null)}>
              Done
            </Button>
          </div>
        </div>
      )}

      {tokens.length > 0 && (
        <ul aria-label="个人令牌" className="flex flex-col divide-y divide-line border-y border-line">
          {tokens.map((token) => (
            <li key={token.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium [overflow-wrap:anywhere]">{token.name}</span>
                <span className="text-meta text-muted">{[token.readOnly ? "只读" : "读写", token.expires, token.lastUsed].join(" · ")}</span>
              </div>
              <Button variant="text" size="sm" onClick={() => setRevoking(token)}>
                Revoke <span className="sr-only">{token.name}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <form className="flex flex-col gap-3" onSubmit={(event) => void make(event)}>
        <Input
          label="名称"
          hint="用途说明，例如脚本名称。"
          placeholder="例如：每日脚本"
          autoComplete="off"
          maxLength={TOKEN_NAME_MAX}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-[7px]">
            <span id={accessId} className="text-label text-muted">
              Access
            </span>
            <SegmentedControl aria-labelledby={accessId} options={ACCESS} value={access} onValueChange={setAccess} />
          </div>
          <Select label="有效期" value={expiryValue(expiry)} onChange={(event) => setExpiry(expiryOf(event.target.value))}>
            {TOKEN_EXPIRIES.map((option) => (
              <option key={expiryValue(option.days)} value={expiryValue(option.days)}>
                {option.label}
              </option>
            ))}
          </Select>
          <Button type="submit" variant="secondary" aria-disabled={making || undefined}>
            {making ? "生成中…" : "生成令牌"}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        title={`Revoke “${revoking?.name ?? ""}”?`}
        description="使用它的程序将无法再连接 Dossier。已撤销的令牌无法恢复，请重新生成一个。"
        confirmLabel="撤销令牌"
        onConfirm={() => {
          if (revoking) void revoke(revoking);
        }}
      />
    </Card>
  );
}
