import { zh } from "./zh";

/**
 * Translate a user-facing string into Chinese. The keys are the English text
 * written in the code, so a missing translation falls back to it. Placeholders
 * are written `{name}` and filled from `vars`.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  const template = zh[text] ?? text;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}
