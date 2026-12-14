"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ApplicationError(props: ErrorPageProps) {
  return <ScreenError {...props} title="这份申请没有加载出来" elsewhere={{ href: "/applications", label: "Back to Applications" }} />;
}
