"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAutosave } from "@/hooks/use-autosave";
import type { ProfilePhoto } from "@/lib/photo";
import { ageOn, isOptionalBasic, LINK_LABEL_MAX, LINK_URL_MAX, linkLabel, MAX_LINKS, type Basics, type BasicsField, type ProfileLink } from "@/lib/profile";

import { saveBasics } from "./actions";
import { PhotoField } from "./photo-field";
import { useTrackSave } from "@/components/save-tracker";
import { useProfileId } from "./profile-id";

type FieldSpec = {
  field: Exclude<BasicsField, "summary" | "headline">;
  label: string;
  wide?: boolean;
  placeholder?: string;
  type?: string;
  autoComplete?: string;
};

// PRO-1, in the prototype's order and layout.
const FIELDS: FieldSpec[] = [
  { field: "name", label: "姓名", wide: true, placeholder: "张伟", autoComplete: "name" },
  { field: "email", label: "邮箱", type: "email", placeholder: "zhang.wei@example.com", autoComplete: "email" },
  { field: "phone", label: "电话", type: "tel", placeholder: "+86 138 0000 0000", autoComplete: "tel" },
  { field: "dob", label: "出生日期", type: "date", autoComplete: "bday" },
  { field: "address", label: "街道地址", wide: true, placeholder: "中山路 12 号", autoComplete: "street-address" },
  { field: "city", label: "城市", placeholder: "上海", autoComplete: "address-level2" },
  { field: "country", label: "国家/地区", placeholder: "中国", autoComplete: "country-name" },
];

// Gentle format hints: they never block saving.
const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const looksLikeWebAddress = (value: string) =>
  /^(https?:\/\/)?[^\s/.]+(\.[^\s/.]+)+(\/\S*)?$/i.test(value.trim());

function formatHint(field: BasicsField, value: string): string | undefined {
  if (!value.trim()) return undefined;
  if (field === "email" && !looksLikeEmail(value)) return "这看起来还不像邮箱地址。";
  return undefined;
}

/** What a link is usually called, offered as the label is typed. */
const LINK_NAMES = ["LinkedIn", "GitHub", "Portfolio", "Website", "GitLab", "LeetCode", "Behance", "Dribbble", "Google Scholar", "ORCID"];

/**
 * The links in Basics (E36-1, public issues 87 and 140): any number up to
 * eight, each with what it's called and where it goes. A link left without a
 * label is named after its site once its address is typed.
 */
export function LinksField({ links, onChange, onLeave, note = "你的网站、LinkedIn、GitHub、作品集：在简历上，每个链接都会显示你在这里填写的名称。" }: { links: ProfileLink[]; onChange: (links: ProfileLink[]) => void; onLeave: () => void; note?: string }) {
  const names = useId();
  // Hints show once you've left an address, not while you're typing in it.
  const [visited, setVisited] = useState<Set<number>>(new Set());
  const change = (index: number, link: Partial<ProfileLink>) => onChange(links.map((entry, at) => (at === index ? { ...entry, ...link } : entry)));
  const move = (index: number, by: -1 | 1) => {
    const next = [...links];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    onChange(next);
    setVisited(new Set());
  };
  const leaveAddress = (index: number) => {
    const link = links[index];
    if (link.url.trim() && !link.label.trim()) change(index, { label: linkLabel(link.url) });
    setVisited((seen) => new Set(seen).add(index));
    onLeave();
  };
  return (
    <fieldset className="col-span-2 flex flex-col gap-2.5">
      <legend className="mb-2 text-label text-ink">
        <Optional label="链接" />
      </legend>
      <datalist id={names}>
        {LINK_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {links.map((link, index) => (
        // By position: a link has no id of its own, and its inputs keep focus while they're typed in.
        <div key={index} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-start gap-2">
          <Input
            aria-label={`链接 ${index + 1}：名称`}
            placeholder="LinkedIn"
            list={names}
            maxLength={LINK_LABEL_MAX}
            value={link.label}
            onChange={(event) => change(index, { label: event.target.value })}
            onBlur={onLeave}
          />
          <Input
            aria-label={`链接 ${index + 1}：地址`}
            placeholder="linkedin.com/in/johndoe"
            autoComplete="url"
            maxLength={LINK_URL_MAX}
            value={link.url}
            onChange={(event) => change(index, { url: event.target.value })}
            onBlur={() => leaveAddress(index)}
            hint={visited.has(index) && link.url.trim() && !looksLikeWebAddress(link.url) ? "这看起来还不像网址，例如 zhangwei.example.com。" : undefined}
          />
          <span className="flex items-center gap-0.5 pt-1">
            <button type="button" className={ICON_BUTTON} aria-label={`上移链接 ${index + 1}`} disabled={index === 0} onClick={() => move(index, -1)}>
              <ArrowUp aria-hidden className="size-4" />
            </button>
            <button type="button" className={ICON_BUTTON} aria-label={`下移链接 ${index + 1}`} disabled={index === links.length - 1} onClick={() => move(index, 1)}>
              <ArrowDown aria-hidden className="size-4" />
            </button>
            <button
              type="button"
              className={ICON_BUTTON}
              aria-label={`删除链接 ${index + 1}`}
              onClick={() => {
                onChange(links.filter((_, at) => at !== index));
                setVisited(new Set());
              }}
            >
              <X aria-hidden className="size-4" />
            </button>
          </span>
        </div>
      ))}
      {links.length < MAX_LINKS && (
        <Button type="button" variant="text" size="sm" className="w-fit" onClick={() => onChange([...links, { label: "", url: "" }])}>
          <Plus aria-hidden className="size-4" />
          添加链接
        </Button>
      )}
      <p className="text-label text-muted">{note}</p>
    </fieldset>
  );
}

const ICON_BUTTON = "inline-flex size-7 items-center justify-center rounded-control text-muted hover:bg-hover hover:text-ink disabled:cursor-not-allowed disabled:text-faint disabled:hover:bg-transparent";

/** A field label that says the field is optional (#216). */
function Optional({ label }: { label: string }) {
  return (
    <>
      {label} <span className="font-normal text-muted">（可选）</span>
    </>
  );
}

/** The Basics section (PRO-1, PRO-2), autosaved as you type (PRO-10), with the photo (#224), saved as it changes. */
export function BasicsSection({
  basics,
  onChange,
  photo,
  onPhotoChange,
}: {
  basics: Basics;
  onChange: (basics: Basics) => void;
  photo: ProfilePhoto | null;
  onPhotoChange: (photo: ProfilePhoto | null) => void;
}) {
  const profileId = useProfileId();
  const track = useTrackSave();
  const { flush } = useAutosave(basics, (value) => track(saveBasics({ ...value, profileId })));
  // Hints show once you've left a field, not while you're typing in it.
  const [visited, setVisited] = useState<Set<BasicsField>>(new Set());

  const set = (field: BasicsField, value: string) => onChange({ ...basics, [field]: value });
  const leave = (field: BasicsField) => {
    setVisited((fields) => new Set(fields).add(field));
    flush();
  };
  const age = ageOn(basics.dob, new Date());

  return (
    <Card className="grid grid-cols-2 gap-x-[18px] gap-y-5">
      <PhotoField photo={photo} onChange={onPhotoChange} />
      {FIELDS.map(({ field, label, wide, placeholder, type, autoComplete }) => (
        <Input
          key={field}
          className={wide ? "col-span-2" : undefined}
          label={isOptionalBasic(field) ? <Optional label={label} /> : label}
          type={type}
          placeholder={placeholder}
          autoComplete={autoComplete}
          value={basics[field]}
          onChange={(event) => set(field, event.target.value)}
          onBlur={() => leave(field)}
          hint={visited.has(field) ? formatHint(field, basics[field]) : undefined}
        />
      ))}
      <LinksField links={basics.links} onChange={(links) => onChange({ ...basics, links })} onLeave={flush} />
      <Checkbox
        className="col-span-2 pt-1"
        label={
          <>
            在简历上显示我的年龄{" "}
            <span className="text-meta text-muted">
              {age === null
                ? "（请先填写出生日期）"
                : `（你今年 ${age} 岁；默认关闭，很多地方建议不写年龄）`}
            </span>
          </>
        }
        checked={basics.showAge}
        onChange={(event) => onChange({ ...basics, showAge: event.target.checked })}
      />
    </Card>
  );
}
