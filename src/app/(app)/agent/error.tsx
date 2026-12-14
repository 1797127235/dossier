"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function AgentError(props: ErrorPageProps) {
  return <ScreenError {...props} title="求职代理加载失败" />;
}
