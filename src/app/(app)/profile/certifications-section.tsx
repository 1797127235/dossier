"use client";

import { useTrackSave } from "@/components/save-tracker";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { useAutosave } from "@/hooks/use-autosave";
import { formatMonthYear, type CertificationItem, type ProfileData } from "@/lib/profile";

import { createCertification, removeCertification, reorderCertifications, restoreCertification, saveCertification } from "./actions";
import { EntryList } from "./entry-list";
import { MonthYearField } from "./month-year-field";
import type { UpdateProfile } from "./skills-section";
import { useProfileId } from "./profile-id";

const optional = (label: string) => (
  <>
    {label} <span className="font-normal text-muted">(optional)</span>
  </>
);

/** The fields of an open certification, autosaved as you type. */
function CertificationForm({
  entry,
  onChange,
  autoFocus,
}: {
  entry: CertificationItem;
  onChange: (entry: CertificationItem) => void;
  autoFocus: boolean;
}) {
  const track = useTrackSave();
  const { flush } = useAutosave(entry, (value) => track(saveCertification(value)));
  const set = (change: Partial<CertificationItem>) => onChange({ ...entry, ...change });

  return (
    <div className="grid grid-cols-2 gap-[18px]" onBlur={flush}>
      <Input
        className="col-span-2"
        label="证书"
        placeholder="例如：无障碍设计认证专家"
        value={entry.name}
        onChange={(event) => set({ name: event.target.value })}
        autoFocus={autoFocus}
      />
      <Input
        className="col-span-2"
        label="颁发机构"
        placeholder="例如：中国电子技术标准化研究院"
        value={entry.issuer}
        onChange={(event) => set({ issuer: event.target.value })}
      />
      <MonthYearField label="获得时间" value={{ month: entry.month, year: entry.year }} onChange={({ month, year }) => set({ month, year })} />
      <MonthYearField
        label="有效期至"
        value={{ month: entry.expiryMonth, year: entry.expiryYear }}
        onChange={({ month, year }) => set({ expiryMonth: month, expiryYear: year })}
      />
      <p className="col-span-2 -mt-2.5 text-label text-muted">没有有效期就留空。简历上会注明它有效到什么时候。</p>
      <Input
        label={optional("证书编号")}
        placeholder="证书编号"
        value={entry.credentialId}
        onChange={(event) => set({ credentialId: event.target.value })}
      />
      <Input
        label={optional("链接")}
        placeholder="verify.example.org/IDI-20481"
        hint="雇主可以在这里核验证书。导出 PDF 后，链接可以点击。"
        value={entry.link}
        onChange={(event) => set({ link: event.target.value })}
      />
      <Checkbox
        className="col-span-2"
        label="显示在简历上"
        hint="关闭后仍保留在个人资料中，但不会出现在简历上，AI 也不会读取。"
        checked={entry.onResumes}
        onChange={(event) => set({ onResumes: event.target.checked })}
      />
    </div>
  );
}

/**
 * Certifications (#293): their own section next to Education, in the user's
 * order. Resumes show them as written; the AI never rewrites them.
 */
export function CertificationsSection({ profile, update }: { profile: ProfileData; update: UpdateProfile }) {
  const profileId = useProfileId();
  return (
    <EntryList
      items={profile.certifications}
      setItems={(change) => update((current) => ({ ...current, certifications: change(current.certifications) }))}
      addLabel="添加证书"
      ordering={{ mode: "manual", save: (ids) => reorderCertifications({ profileId, ids }) }}
      summary={(entry) => ({
        title: entry.name.trim() || "新证书",
        subtitle: entry.issuer.trim(),
        meta: entry.onResumes ? formatMonthYear(entry.year, entry.month) || undefined : "不在简历上",
      })}
      create={() => createCertification({ profileId })}
      remove={(entry) => removeCertification({ id: entry.id })}
      restore={(entry) => restoreCertification({ ...entry, profileId })}
      renderForm={(entry, { onChange, autoFocus }) => (
        <CertificationForm entry={entry} onChange={onChange} autoFocus={autoFocus} />
      )}
    />
  );
}
