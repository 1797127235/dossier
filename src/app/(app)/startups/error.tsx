"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function StartupsError(props: ErrorPageProps) {
  return <ScreenError {...props} title="创业公司列表没有加载出来" />;
}
