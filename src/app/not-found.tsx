import Link from "next/link";

import { ScreenMessage } from "@/components/screen-message";
import { buttonClassName } from "@/components/ui/button";

/** Addresses that don't match any page (E11-4). */
export default function NotFound() {
  return (
    <main className="flex min-h-screen justify-center">
      <ScreenMessage
        standalone
        title="这里没有这个页面"
        actions={
          <Link href="/" className={buttonClassName("primary", "md", "hover:text-on-primary")}>
            前往仪表盘
          </Link>
        }
      >
        <p>链接可能已过期或输入有误。你保存的内容都还在原处。</p>
      </ScreenMessage>
    </main>
  );
}
