"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ApplicationsError(props: ErrorPageProps) {
  return <ScreenError {...props} title="申请列表没有加载出来" />;
}
