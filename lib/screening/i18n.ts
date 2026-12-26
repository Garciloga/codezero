import { peopleText } from "../people-intelligence/i18n";
import { SCREENING_TRANSLATIONS } from "./i18n-data";

/** Background Screening copy: Spanish source, EN/PT/FR translations; falls back to the shared people dictionary. */
export function st(locale: string, spanish: string): string {
  if (locale === "es" || !spanish) return spanish;
  const hit = SCREENING_TRANSLATIONS[spanish]?.[locale as "en" | "pt" | "fr"];
  return hit ?? peopleText(locale, spanish);
}
