import { WIKI, type Instruction } from "./instructions";

// The setup guide's Gmail and Calendar step (E21-5): Google Cloud's steps,
// as Google's docs gave them on 5 November 2026 (Google Auth Platform's
// Branding, Audience and Clients pages).

export const GOOGLE_STEPS: readonly Instruction[] = [
  {
    text: "用 Google 账号登录 Google Cloud 并创建项目。命名为 **Dossier**，点击 **Create**。",
    link: { href: "https://console.cloud.google.com/projectcreate", label: "Google Cloud" },
  },
  {
    text: "启用 Gmail API：确认页面顶部已选中新项目，然后点击 **Enable**。",
    link: { href: "https://console.cloud.google.com/apis/enableflow;apiid=gmail.googleapis.com", label: "Gmail API" },
  },
  {
    text: "用同样的方式启用 Google Calendar API。",
    link: { href: "https://console.cloud.google.com/apis/enableflow;apiid=calendar-json.googleapis.com", label: "Google Calendar API" },
  },
  {
    text: "设置登录界面：点击 **Get started**，应用名称填 **Dossier** 并填写你的邮箱，选择 **External**，再次填写邮箱，同意政策后点击 **Create**。",
    link: { href: "https://console.developers.google.com/auth/branding", label: "Branding" },
  },
  {
    text: "打开 **Audience**，点击 **Publish app** 并确认。否则 Google 每 7 天会断开连接。",
    link: { href: "https://console.developers.google.com/auth/audience", label: "Audience" },
  },
  {
    text: "打开 **Clients**，点击 **Create client**。选择 **Web application**，命名为 Dossier。在 **Authorized redirect URIs** 下点击 **Add URI**，粘贴下方地址。不要勾选 **Use this client for an AI-powered agent**，然后点击 **Create**。",
    link: { href: "https://console.developers.google.com/auth/clients", label: "Clients" },
  },
  { text: "将 **Client ID** 和 **Client secret** 复制到下方字段。Google 只显示一次密钥，关闭窗口前请先复制。" },
  {
    text: "点击 **连接 Google**。Google 会警告应用未经验证：这是你自己的应用，点击 **Advanced**，再点 **Go to Dossier (unsafe)**，并允许它请求的权限。",
  },
];

export const GOOGLE_HELP = `${WIKI}/Connecting-Gmail-and-Calendar`;

/**
 * Why Google won't take this redirect address, if it won't: it wants https,
 * except on localhost, and a name rather than an IP address.
 */
export function googleAddressProblem(redirectUri: string): "http" | "ip" | null {
  const { protocol, hostname } = new URL(redirectUri);
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]") return null;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname) || hostname.startsWith("[")) return "ip";
  return protocol === "https:" ? null : "http";
}
