"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

export default function ProfileError(props: ErrorPageProps) {
  return <ScreenError {...props} title="个人资料没有加载出来" />;
}
