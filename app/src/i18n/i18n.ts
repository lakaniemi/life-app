// Plural keys need Intl.PluralRules, which Hermes doesn't fully provide.
import "intl-pluralrules";

import { getLocales, type Locale } from "expo-localization";
import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";

import en from "@/i18n/en.json";

export const resources = {
  en: { translation: en },
};

type Language = keyof typeof resources;

const fallbackLanguage: Language = "en";

export const pickLanguage = (
  locales: Pick<Locale, "languageCode">[],
): Language => {
  for (const { languageCode } of locales) {
    if (languageCode !== null && Object.hasOwn(resources, languageCode)) {
      return languageCode as Language;
    }
  }
  return fallbackLanguage;
};

const language = pickLanguage(getLocales());

// Plain "en" would format dates the American way ("Oct 12").
const dateLocales: Record<Language, string> = { en: "en-GB" };

export const dateLocale = dateLocales[language];

export const i18n = createInstance();

// The resources are bundled, so init is synchronous and the first render
// already has its copy.
void i18n.use(initReactI18next).init({
  resources,
  lng: language,
  fallbackLng: fallbackLanguage,
  // React already escapes rendered strings.
  interpolation: { escapeValue: false },
});
