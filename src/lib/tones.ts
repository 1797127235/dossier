import { Tone } from "@/generated/prisma/enums";

/** Cover letter tones (NEW-6, SET-6), with the sign-off each one uses (APP-10). */
export const TONES: Record<Tone, { label: string; description: string; signOff: string }> = {
  [Tone.WARM]: { label: "温暖", description: "亲切、积极。", signOff: "此致敬礼，" },
  [Tone.DIRECT]: { label: "直接", description: "句子简短，直截了当。", signOff: "祝好，" },
  [Tone.FORMAL]: { label: "正式", description: "传统、得体。", signOff: "谨致问候，" },
};
