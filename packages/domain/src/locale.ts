import { z } from "zod";

/**
 * Support language = the learner's first language, used for instructions,
 * explanations, glossaries and coaching. Target content stays in English.
 * Chinese is the launch language; adding a language means adding it here and
 * adding message catalogs in the API and clients.
 */
export const supportLanguageIds = ["zh-CN", "en"] as const;
export const supportLanguageSchema = z.enum(supportLanguageIds);
export type SupportLanguage = z.infer<typeof supportLanguageSchema>;

export const supportLanguageCatalog: Record<SupportLanguage, { nativeName: string; englishName: string }> = {
  "zh-CN": { nativeName: "简体中文", englishName: "Simplified Chinese" },
  en: { nativeName: "English", englishName: "English" },
};

export const defaultSupportLanguage: SupportLanguage = "zh-CN";
