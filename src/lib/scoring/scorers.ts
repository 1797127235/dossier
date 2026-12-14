// The scoring models (#274, E25-2): each one definition here, for the server,
// Settings → Scoring, the setup guide and the Usage screen alike. The server
// side of each (how it scores, how it's tested) is in src/lib/scoring/models.ts.

export const SCORERS = ["AI", "JEV", "DECISIONS", "OPENROUTER"] as const;
export type Scorer = (typeof SCORERS)[number];

/** Each scoring model's row on the Usage screen (#290), in this order there. */
export const SCORER_USAGE = [
  { task: "score-posting", label: "职位评分", hint: "在“职位”和求职代理中使用你的 AI 模型评分" },
  { task: "score-posting-jev", label: "使用 Jev 评分", hint: "同样的事情，由 TypeSafe 的 Jev 完成" },
  { task: "score-posting-decisions", label: "使用 OpenAI Decisions 评分", hint: "同样的事情，由 OpenAI Decisions 完成" },
  { task: "score-posting-openrouter", label: "使用 OpenRouter 评分", hint: "同样的事情，由 OpenRouter 上的模型完成" },
] as const;
type UsageRow = (typeof SCORER_USAGE)[number];

/** The OpenRouter model that scores until another is chosen (E25-4): cheap, and it holds answers to a JSON schema. */
export const OPENROUTER_SCORING_MODEL = "openai/gpt-6-luna";

/** Like the job sources' keys: saved here, from an environment variable, missing, or saved under another DOSSIER_SECRET. */
export type ScoringKeyState = "none" | "set" | "unreadable" | "env";

/**
 * A scoring model's own key: the setting it's saved in, encrypted, the
 * variable that can set it instead (null for none), and where to get one.
 */
type ScorerKey = {
  label: string;
  setting: "typesafeKeyEnc" | "decisionsKeyEnc" | "openrouterScoringKeyEnc";
  envName: "DOSSIER_TYPESAFE_KEY" | null;
  getKey: { href: string; text: string };
};

/** What the setup guide says about a scoring model with a key of its own (E25-8). */
type ScorerSetup = {
  cost: string;
  data: string;
  steps: { text: string; link?: { href: string; label: string } }[];
  /** Its section on the wiki's page about AI providers. */
  wikiAnchor: string;
};

export type ScorerInfo = {
  name: string;
  description: string;
  tag: string;
  usage: UsageRow;
  /** Null for the AI model, which uses Settings → AI provider. */
  key: ScorerKey | null;
  /** What it's sent, shown when it's chosen; null when that's the AI provider's. */
  privacy: string | null;
  /** What its connection test does, while it runs. */
  testing: string;
  /** For the setup guide; null for the AI model. */
  setup: ScorerSetup | null;
};

const PROFILE_SENT = "并附带用于评分的个人资料，但不含姓名、联系方式、推荐人和链接";

export const SCORER_INFO: Record<Scorer, ScorerInfo> = {
  AI: {
    name: "你的 AI 模型",
    description: "设置 → AI 提供商 中的 AI（或在其中单独设置的评分提供商）会回答评分问题，并用自己的话说明理由。",
    tag: "使用你的 AI 提供商",
    usage: SCORER_USAGE[0],
    key: null,
    privacy: null,
    testing: "正在向你的 AI 模型请求一个词…",
    setup: null,
  },
  JEV: {
    name: "TypeSafe 的 Jev",
    description: "专为快速判断打造的模型。它直接回答同样的问题而不写文字，因此每个因素都会说明答案的含义。",
    tag: "需要 TypeSafe 密钥",
    usage: SCORER_USAGE[1],
    key: { label: "TypeSafe 密钥", setting: "typesafeKeyEnc", envName: "DOSSIER_TYPESAFE_KEY", getKey: { href: "https://console.typesafe.ai/keys", text: "TypeSafe 控制台" } },
    privacy: `每个评分的职位都会发送给 TypeSafe，${PROFILE_SENT}。Jev 最擅长英文：其他语言的职位判断会差一些。`,
    testing: "正在向 Jev 提一个简短问题…",
    setup: {
      cost: "TypeSafe 按读取的职位收费。它仍处于早期访问阶段，新账户可能需要等待密钥。",
      data: `每个评分的职位都会发送给 TypeSafe，${PROFILE_SENT}。TypeSafe 不会用它训练。Jev 最擅长英文。`,
      steps: [{ text: "注册 TypeSafe，然后打开控制台的密钥页面并创建一个密钥。", link: { href: "https://console.typesafe.ai/keys", label: "TypeSafe 控制台" } }, { text: "复制密钥并粘贴到下方。" }],
      wikiAnchor: "scoring-with-jev",
    },
  },
  DECISIONS: {
    name: "OpenAI Decisions",
    description: "OpenAI 用于结构化判断的 API。它直接回答同样的问题而不写文字，因此每个因素都会说明答案的含义。",
    tag: "需要 OpenAI 密钥",
    usage: SCORER_USAGE[2],
    key: { label: "OpenAI 密钥", setting: "decisionsKeyEnc", envName: null, getKey: { href: "https://platform.openai.com/api-keys", text: "OpenAI API 密钥页面" } },
    privacy: `每个评分的职位都会发送给 OpenAI 的 Decisions API（使用 gpt-6-luna 模型），${PROFILE_SENT}。`,
    testing: "正在向 OpenAI Decisions 提一个简短问题…",
    setup: {
      cost: "OpenAI 按每个职位读取的 token 低价收费；回答不收费。",
      data: `每个评分的职位都会发送给 OpenAI，${PROFILE_SENT}。OpenAI 不会用 API 收到的内容训练。`,
      steps: [
        { text: "登录 OpenAI 平台；如果账户还没有支付方式，请添加一个。", link: { href: "https://platform.openai.com", label: "OpenAI 平台" } },
        { text: "创建 API 密钥并粘贴到下方。", link: { href: "https://platform.openai.com/api-keys", label: "OpenAI API 密钥页面" } },
      ],
      wikiAnchor: "scoring-with-openai-decisions",
    },
  },
  OPENROUTER: {
    name: "OpenRouter",
    description: "由你选择的 OpenRouter 模型回答评分问题并说明理由，与撰写文档的 AI 分开。",
    tag: "需要 OpenRouter 密钥",
    usage: SCORER_USAGE[3],
    key: { label: "OpenRouter 密钥", setting: "openrouterScoringKeyEnc", envName: null, getKey: { href: "https://openrouter.ai/settings/keys", text: "OpenRouter 密钥页面" } },
    privacy: `每个评分的职位都会发送给 OpenRouter 和你所选模型的公司，${PROFILE_SENT}。Dossier 会要求 OpenRouter 只使用不保留、不训练这些数据的公司。`,
    testing: "正在向 OpenRouter 上的模型请求一个词…",
    setup: {
      cost: "OpenRouter 按每个职位的读取和模型回答收费，价格取决于所选模型。",
      data: `每个评分的职位都会发送给 OpenRouter 和模型公司，${PROFILE_SENT}。Dossier 会要求它跳过保留或训练这些数据的公司。`,
      steps: [
        { text: "登录 OpenRouter 并充值。", link: { href: "https://openrouter.ai", label: "OpenRouter" } },
        { text: "创建密钥并粘贴到下方。", link: { href: "https://openrouter.ai/settings/keys", label: "OpenRouter 密钥页面" } },
      ],
      wikiAnchor: "scoring-with-openrouter",
    },
  },
};

/** The settings that hold scoring models' keys: never exported, and kept on import. */
export const SCORER_KEY_SETTINGS: readonly string[] = SCORERS.flatMap((scorer) => SCORER_INFO[scorer].key?.setting ?? []);

/** What Settings → Scoring shows: the choice, each key's state (never a key) and OpenRouter's model. */
export type ScoringView = { scorer: Scorer; keys: Partial<Record<Scorer, ScoringKeyState>>; openrouterModel: string };

export const scorerKeyMissing = (scorer: Scorer) => `请先在 设置 → 评分 中填写你的 ${SCORER_INFO[scorer].key?.label ?? "密钥"}。`;
export const scorerKeyUnreadable = (scorer: Scorer) => `无法读取已保存的 ${SCORER_INFO[scorer].key?.label ?? "密钥"}。请在 设置 → 评分 中重新填写。`;
