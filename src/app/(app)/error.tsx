"use client";

import { ScreenError, type ErrorPageProps } from "@/components/screen-error";

/** When a screen in the app fails to load (E11-4); the sidebar stays. */
export default function AppError(props: ErrorPageProps) {
  return <ScreenError {...props} title="这个页面没有加载出来" elsewhere={{ href: "/applications", label: "Open your applications" }} />;
}
