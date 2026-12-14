"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { useState, type FormEvent } from "react";

import { toastResult } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

import { addPositionByHand } from "./actions";

const EMPTY = { title: "", company: "", url: "", place: "", salary: "", description: "" };

/**
 * "Add a position" (E40-2, plan K2): one found somewhere no portal reaches,
 * typed in and kept under Saved as added by you. Nothing goes to an AI model.
 * From there it becomes an application like any other posting: Start
 * application writes it, or just tracks it.
 */
export function AddPosition() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const set = (name: keyof typeof EMPTY) => (event: { target: { value: string } }) => setFields((current) => ({ ...current, [name]: event.target.value }));
  const missing = !fields.title.trim() && !fields.company.trim();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || missing) return;
    setBusy(true);
    const result = toastResult(await addPositionByHand(fields));
    setBusy(false);
    if (!result.ok) return;
    setOpen(false);
    setFields(EMPTY);
    router.push("/jobs?show=saved", { scroll: false });
  };

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="secondary" size="sm">
          <Plus size={14} aria-hidden="true" />
          添加职位
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100vh-32px)] w-[min(520px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col gap-5 overflow-y-auto rounded-dialog border border-line-popover bg-card p-6 shadow-menu">
          <div className="flex flex-col gap-1">
            <Dialog.Title className="font-serif text-[22px] leading-tight">添加职位</Dialog.Title>
            <Dialog.Description className="text-meta text-pretty text-muted">
              你在 Dossier 搜不到的地方发现的职位。它会放进“已收藏”，不会发送给任何 AI 模型。职位原文是可选的：只有生成文书时才需要，仅做记录则不必填写。
            </Dialog.Description>
          </div>
          <form className="flex flex-col gap-4" onSubmit={(event) => void submit(event)}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="职位名称" value={fields.title} onChange={set("title")} />
              <Input label="公司" value={fields.company} onChange={set("company")} />
              {/* Text, not url: "jobs.example/42" is taken too, with https:// added on the server. */}
              <Input label="链接" type="text" inputMode="url" autoComplete="url" placeholder="https://" className="sm:col-span-2" value={fields.url} onChange={set("url")} />
              <Input label="地点" placeholder="城市，或“远程”" value={fields.place} onChange={set("place")} />
              <Input label="薪资" hint="按职位原文填写。" value={fields.salary} onChange={set("salary")} />
              <Textarea label="职位原文" hint="可选。" className="sm:col-span-2" textareaClassName="min-h-28" value={fields.description} onChange={set("description")} />
            </div>
            <div className="flex flex-wrap justify-end gap-2.5">
              <Dialog.Close asChild>
                <Button type="button" variant="secondary">
                  取消
                </Button>
              </Dialog.Close>
              <Button type="submit" aria-disabled={busy || missing || undefined}>
                {busy ? "添加中…" : "添加到已收藏"}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
