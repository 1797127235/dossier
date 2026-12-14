"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ResumeError(props: ErrorPageProps) {
  return <ScreenError {...props} title="基础简历加载失败" />;
}
