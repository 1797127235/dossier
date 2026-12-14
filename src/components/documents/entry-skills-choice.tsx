"use client";

import { Checkbox } from "@/components/ui/checkbox";

/**
 * Whether a resume prints the "Skills · …" line under each role and project
 * (E36-3, public issue 151). A resume that never used this follows Settings
 * → Documents; using it is that resume's own choice from then on. The Skills
 * section, and which skills belong to which entry, stay as they are.
 */
export function EntrySkillsChoice({ checked, onChange }: { checked: boolean; onChange: (shown: boolean) => void }) {
  return (
    <Checkbox
      label="显示每条经历的技能"
      hint="职位或项目下方的“技能 · …”一行。“技能”分区无论如何都会保留。"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
    />
  );
}
