"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { toast, toastResult } from "@/components/toast";
import { Button, buttonClassName } from "@/components/ui/button";
import { useJob } from "@/hooks/use-job";
import type { PostingState } from "@/lib/job-search/search";

import { prepareAgentDraft } from "../agent/actions";

/**
 * A posting the job agent scored (E22-8): Prepare draft, which writes its
 * draft in the background for review on the Agent screen, or a link to the
 * draft once there is one.
 */
export function AgentDraft({ agent }: { agent: NonNullable<PostingState["agent"]> }) {
  const router = useRouter();
  const [jobId, setJobId] = useState<string | null>(null);
  const [starting, startTransition] = useTransition();
  const job = useJob<{ applicationId: string }>(jobId, 0, (update) => {
    if (update.status === "DONE") {
      setJobId(null);
      toast("草稿已准备好，可以在“求职代理”页面查看。");
      router.refresh();
    } else if (update.status === "FAILED") {
      setJobId(null);
      toast(update.error ?? "无法准备草稿。");
      router.refresh();
    }
  });

  if (agent.status === "DRAFTED" && agent.applicationId) {
    return (
      <Link href={`/applications/${agent.applicationId}`} className={buttonClassName("secondary", "sm")}>
        查看草稿
      </Link>
    );
  }
  if (agent.status !== "SCORED" && agent.status !== "DRAFTING") return null;
  const preparing = starting || Boolean(jobId) || agent.status === "DRAFTING";

  const prepare = () =>
    startTransition(async () => {
      const result = toastResult(await prepareAgentDraft({ candidateId: agent.candidateId }));
      if (!result.ok) return;
      if (result.data.applicationId) router.refresh();
      else setJobId(result.data.jobId);
    });

  return (
    <>
      <Button variant="secondary" size="sm" aria-disabled={preparing || undefined} onClick={() => !preparing && prepare()}>
        {preparing ? "正在准备草稿…" : "准备草稿"}
      </Button>
      {jobId && job?.step && (
        <span role="status" className="text-meta text-muted">
          {job.step}
        </span>
      )}
    </>
  );
}
