import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";

import es from "./locales/es.json";

export const defaultNamespace = "translation";

export const resources = {
  es: { translation: es },
} as const;

const i18n = createInstance();

// Interface text starts in Spanish; other languages are added as extra resource files later.
void i18n.use(initReactI18next).init({
  resources,
  lng: "es",
  fallbackLng: "es",
  defaultNS: defaultNamespace,
  interpolation: { escapeValue: false },
});

export default i18n;
