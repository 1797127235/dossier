"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function SettingsError(props: ErrorPageProps) {
  return <ScreenError {...props} title="设置没有加载出来" />;
}
