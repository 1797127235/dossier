import { AiProvider } from "@/generated/prisma/enums";

import { WIKI, type Instruction } from "./instructions";

// The setup guide's AI step (E21-2): what people care about first, then one
// or two providers for it, each with what it costs, where the data goes and
// the steps to a key. Free hosted tiers aren't offered: Google's may train on
// what's sent and have people read it, Mistral's says it may train, and
// OpenRouter's free models can go to providers that do. Resumes don't belong
// there (decided 5 November 2026). The only free choice is your own computer.

export type AiPriority = "private" | "writing" | "cost" | "other";

export const AI_PRIORITIES: readonly { value: AiPriority; name: string; description: string }[] = [
  {
    value: "private",
    name: "免费且私密",
    description: "AI 运行在你自己的电脑上：数据不离开电脑，也不花钱。需要较新的电脑，撰写要几分钟而不是几秒钟。",
  },
  { value: "writing", name: "最佳写作质量", description: "最知名的 AI 公司。购买少量额度，按用量付费。" },
  { value: "cost", name: "最低成本", description: "Google 和 Mistral 更便宜的小模型。购买少量额度，按用量付费。" },
  { value: "other", name: "其他选择", description: "OpenRouter，用一个密钥访问多家公司的模型；或你已有的 AI 服务器。" },
];

export type AiChoiceId = "lmstudio" | "ollama" | "openai" | "anthropic" | "gemini" | "mistral" | "openrouter";

export type AiChoice = {
  id: AiChoiceId;
  priority: AiPriority;
  name: string;
  /** Who's behind it, or what it is, in a few words. */
  about: string;
  provider: AiProvider;
  /** A hosted one's address; a local one is looked for on this computer instead (LOCAL_ADDRESSES). */
  baseUrl: string;
  /** Models in the order Dossier would pick them; the first one the account has is used. Empty for a local one, whose models are the user's. */
  models: readonly string[];
  cost: string;
  data: string;
  /** For a local one: what the computer needs. */
  needs?: string;
  steps: readonly Instruction[];
  /** The key to paste, if any. */
  key: { label: string; startsWith?: string } | null;
  help: string;
};

const OPENROUTER_KEYS = "https://openrouter.ai/keys";

export const AI_CHOICES: readonly AiChoice[] = [
  {
    id: "lmstudio",
    priority: "private",
    name: "LM Studio",
    about: "在你自己电脑上运行 AI 模型的应用，无需输入命令。",
    provider: AiProvider.LMSTUDIO,
    baseUrl: "",
    models: [],
    cost: "免费。",
    data: "数据不会离开你的电脑。",
    needs: "最好有 16 GB 以上内存；Windows 上，独立显存 4 GB 以上的显卡会大有帮助。Apple 电脑需要 M 系列芯片。",
    steps: [
      { text: "下载并安装 LM Studio。", link: { href: "https://lmstudio.ai/download", label: "LM Studio 下载页" } },
      { text: "打开 **Discover** 标签，搜索 **Qwen**，下载一个 7B 模型。文件有几个 GB。" },
      { text: "打开 **Developer** 标签，在顶部开启服务器。让 LM Studio 保持打开。" },
      { text: "如果 Dossier 运行在家里另一台电脑上，请在服务器设置中开启 **Serve on Local Network**。" },
      { text: "点击下方的 **查找 LM Studio**。" },
    ],
    key: null,
    help: `${WIKI}/Choosing-an-AI-provider#lm-studio`,
  },
  {
    id: "ollama",
    priority: "private",
    name: "Ollama",
    about: "在你自己电脑上运行 AI 模型。只需输入一条命令即可获取模型。",
    provider: AiProvider.LOCAL,
    baseUrl: "",
    models: [],
    cost: "免费。",
    data: "只要使用在本地运行的模型，数据就不会离开你的电脑。名称以“cloud”结尾的模型会改在 Ollama 的服务器上运行。",
    needs: "较新的电脑：模型下载有数 GB，没有强劲显卡会很慢。Mac 需要 macOS Sonoma 或更新版本。",
    steps: [
      { text: "下载并安装 Ollama。", link: { href: "https://ollama.com/download", label: "Ollama 下载页" } },
      { text: "打开终端（Windows 上是 **PowerShell**），输入 **ollama pull qwen2.5:7b** 并回车。会下载约 5 GB。" },
      { text: "让 Ollama 保持运行，然后点击下方的 **查找 Ollama**。" },
    ],
    key: null,
    help: `${WIKI}/Choosing-an-AI-provider#local-model-with-ollama`,
  },
  {
    id: "openai",
    priority: "writing",
    name: "OpenAI",
    about: "ChatGPT 背后的公司。",
    provider: AiProvider.OPENAI,
    baseUrl: "https://api.openai.com/v1",
    models: ["gpt-6.1-terra", "gpt-6-luna"],
    cost: "需要先购买额度，至少 5 美元，每份简历或求职信会用掉一点。ChatGPT Plus 订阅不包含这部分。",
    data: "你的资料（不含联系方式）和你添加的职位会发送给 OpenAI。除非你选择共享，否则它不会用这些数据训练模型。",
    steps: [
      { text: "注册或登录 OpenAI 开发者平台。", link: { href: "https://platform.openai.com/", label: "OpenAI 平台" } },
      { text: "在 **Billing** 中添加银行卡，购买至少 5 美元额度。自动充值默认开启，可自行关闭。" },
      {
        text: "打开 **API keys**，点击 **Create new secret key**。首次创建密钥时，OpenAI 会通过短信或 WhatsApp 向你的手机发送验证码。",
        link: { href: "https://platform.openai.com/api-keys", label: "OpenAI API 密钥" },
      },
      { text: "立即复制密钥：它只显示一次。粘贴到下方。" },
    ],
    key: { label: "OpenAI API 密钥", startsWith: "sk-" },
    help: `${WIKI}/Choosing-an-AI-provider#openai`,
  },
  {
    id: "anthropic",
    priority: "writing",
    name: "Claude",
    about: "Anthropic 的 AI。",
    provider: AiProvider.ANTHROPIC,
    baseUrl: "https://api.anthropic.com",
    models: ["claude-sonnet-5-5", "claude-haiku-5-5"],
    cost: "需要先购买额度，每份简历或求职信会用掉一点。Claude Pro 订阅不包含这部分。",
    data: "你的资料（不含联系方式）和你添加的职位会发送给 Anthropic。默认不会用它们训练模型。",
    steps: [
      { text: "注册或登录 Claude 开发者平台。", link: { href: "https://platform.claude.com/", label: "Claude 平台" } },
      { text: "打开 **Billing**，点击 **Buy credits**，选择金额。", link: { href: "https://platform.claude.com/settings/billing", label: "账单" } },
      {
        text: "打开 **API keys**，点击 **Create key**。选择一个工作区（默认即可），有效期设为 **Never**：之后无法更改。",
        link: { href: "https://platform.claude.com/settings/keys", label: "Claude API 密钥" },
      },
      { text: "复制以 sk-ant- 开头的密钥。它只显示一次。粘贴到下方。" },
    ],
    key: { label: "Claude API 密钥", startsWith: "sk-ant-" },
    help: `${WIKI}/Choosing-an-AI-provider#anthropic`,
  },
  {
    id: "gemini",
    priority: "cost",
    name: "Gemini",
    about: "Google 的 AI，通过 Google AI Studio 使用。",
    provider: AiProvider.OPENAI,
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    models: ["gemini-3.5-flash-lite", "gemini-3.8-flash"],
    cost: "需要先开通账单并购买额度，至少 5 美元。Google AI 订阅不包含这部分。",
    data: "你的资料（不含联系方式）和你添加的职位会发送给 Google。开通账单后，Google 不会用它们改进产品；未开通时，Google 可能会使用，且可能有人工审阅，所以要先开通账单。",
    steps: [
      { text: "用 Google 账号登录 Google AI Studio，并接受其条款。", link: { href: "https://aistudio.google.com/", label: "Google AI Studio" } },
      {
        text: "在 **API keys** 页面点击 **Set up billing**，关联账单账户并购买至少 5 美元额度。请在使用密钥前完成。",
        link: { href: "https://aistudio.google.com/api-keys", label: "AI Studio API 密钥" },
      },
      { text: "在同一页面点击 **Create API key**，复制后粘贴到下方。" },
    ],
    key: { label: "Gemini API 密钥" },
    help: `${WIKI}/Choosing-an-AI-provider#gemini`,
  },
  {
    id: "mistral",
    priority: "cost",
    name: "Mistral",
    about: "一家法国 AI 公司。",
    provider: AiProvider.MISTRAL,
    baseUrl: "https://api.mistral.ai/v1",
    models: ["mistral-small-2603", "mistral-small-latest"],
    cost: "需要先开通按量付费并充值。Mistral 的 Pro 订阅每月包含少量 API 额度。",
    data: "你的资料（不含联系方式）和你添加的职位会发送给 Mistral。在你关闭相关选项前，它可能会用这些数据改进模型；关闭是下面的步骤之一。",
    steps: [
      { text: "注册或登录 Mistral 控制台。", link: { href: "https://console.mistral.ai/", label: "Mistral 控制台" } },
      { text: "在 **Billing** 中添加支付方式，开启按量付费，然后点击 **Add credits**。" },
      { text: "在 **Admin Panel** 中打开 **Privacy**，关闭 **Anonymous improvement data**。" },
      {
        text: "打开 **API keys** 并创建密钥。立即复制：它只显示一次。粘贴到下方。",
        link: { href: "https://console.mistral.ai/api-keys", label: "Mistral API 密钥" },
      },
    ],
    key: { label: "Mistral API 密钥" },
    help: `${WIKI}/Choosing-an-AI-provider#mistral`,
  },
  {
    id: "openrouter",
    priority: "other",
    name: "OpenRouter",
    about: "一个密钥访问多家公司的模型。Dossier 默认使用 OpenAI 模型。",
    provider: AiProvider.OPENAI,
    baseUrl: "https://openrouter.ai/api/v1",
    models: ["openai/gpt-6.1-terra", "google/gemini-3.8-flash"],
    cost: "需要先购买额度，至少 5 美元，另加 OpenRouter 约 5.5% 的手续费。",
    data: "你的资料（不含联系方式）和你添加的职位会发送给 OpenRouter，再转给模型所属公司。Dossier 会要求 OpenRouter 跳过用所收数据训练模型的公司。",
    steps: [
      { text: "注册或登录 OpenRouter。", link: { href: "https://openrouter.ai/", label: "OpenRouter" } },
      { text: "购买至少 5 美元额度。", link: { href: "https://openrouter.ai/settings/credits", label: "OpenRouter 额度" } },
      { text: "在隐私设置中，对付费和免费模型都禁止使用你数据的提供商。", link: { href: "https://openrouter.ai/settings/privacy", label: "OpenRouter 隐私设置" } },
      { text: "创建密钥并命名。立即复制并粘贴到下方。", link: { href: OPENROUTER_KEYS, label: "OpenRouter 密钥" } },
    ],
    key: { label: "OpenRouter 密钥", startsWith: "sk-or-" },
    help: `${WIKI}/Choosing-an-AI-provider#openai-compatible-servers`,
  },
];

export function aiChoice(id: AiChoiceId): AiChoice {
  return AI_CHOICES.find((choice) => choice.id === id)!;
}

/** Where a model on this computer usually answers: without Docker, from Docker on the same computer, and Compose's Ollama service. */
export const LOCAL_ADDRESSES: Record<"lmstudio" | "ollama", readonly string[]> = {
  lmstudio: ["http://localhost:1234", "http://host.docker.internal:1234"],
  ollama: ["http://localhost:11434", "http://host.docker.internal:11434", "http://ollama:11434"],
};

/** The model to use: the first of `wanted` the server lists (Gemini lists them as models/…), else the first wanted, if the list said nothing. */
export function pickModel(wanted: readonly string[], served: readonly string[]): string | null {
  const found = wanted.find((model) => served.some((id) => id === model || id === `models/${model}`));
  if (found) return found;
  return served.length === 0 ? (wanted[0] ?? null) : null;
}

/** Which of the guide's choices a saved provider and address are, if any. */
export function choiceOf(provider: AiProvider, baseUrl: string): AiChoiceId | null {
  if (provider === AiProvider.LMSTUDIO) return "lmstudio";
  if (provider === AiProvider.LOCAL) return "ollama";
  const host = URL.canParse(baseUrl) ? new URL(baseUrl).hostname : "";
  return AI_CHOICES.find((choice) => choice.provider === provider && choice.baseUrl && new URL(choice.baseUrl).hostname === host)?.id ?? null;
}
