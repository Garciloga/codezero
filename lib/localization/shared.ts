export const LOCALES = ['es', 'en', 'pt', 'fr'] as const;
export type Locale = typeof LOCALES[number];
export type Messages = Record<string, string>;
export const LANGUAGE_NAMES: Record<Locale, string> = { es: 'Español', en: 'English', pt: 'Português', fr: 'Français' };
export const LANGUAGE_TAGS: Record<Locale, string> = { es: 'es-MX', en: 'en', pt: 'pt-BR', fr: 'fr' };
export const LOCALE_COOKIE = 'codezero_locale';
export function validLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
// Founder's history: the only authored copy allowed to keep the original brand name.
export const HISTORICAL_BRAND_COPY = ["Empezó con el nombre CodeZero,", "Inicialmente comenzó como CodeZero,"];
export function normalizeText(text: string) { return text.replace(/\s+/g, ' ').trim(); }
// "{0} de {1}" would also match a person called "Ana de León". Templates whose fixed text is only connectors match numbers alone.
const CONNECTORS = new Set('a al con da das de del des do dos du e el em en et la las le les los na no o ou para por sin sur u y à é'.split(' '));
const onlyConnectors = (template: string) => (template.replace(/\{\d+\}/g, ' ').match(/\p{L}+/gu) ?? []).every(word => CONNECTORS.has(word.toLowerCase()));
// "{0} pendientes" is a counter. With free text it would leave half of "Recordatorios pendientes" untranslated.
const counter = (template: string) => /^\{\d+\} \p{Ll}+$/u.test(template);
export function translator(messages: Messages) {
  const normalized = new Map(Object.entries(messages).map(([key, value]) => [normalizeText(key), value]));
  const templates = Object.entries(messages).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => {
    const order: number[] = [], slot = onlyConnectors(key) || counter(key) ? '([\\d.,]+)' : '(.*?)';
    const pattern = normalizeText(key).split(/(\{\d+\})/).map(part => {
      const match = part.match(/^\{(\d+)\}$/);
      if (match) { order.push(Number(match[1])); return slot; }
      return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }).join('');
    return { pattern: new RegExp('^' + pattern + '$'), value, order };
  });
  return (source: string): string => {
    const key = normalizeText(source);
    let result = messages[source] ?? normalized.get(key);
    if (result === undefined) for (const entry of templates) {
      const match = key.match(entry.pattern);
      if (match) {
        result = entry.value.replace(/\{(\d+)\}/g, (token, index) => {
          const position = entry.order.indexOf(Number(index));
          return position >= 0 ? match[position + 1] : token;
        });
        break;
      }
    }
    // The founder's history names the original brand; preserve that historical fact.
    const brand = (copy: string) => HISTORICAL_BRAND_COPY.some(prefix => key.startsWith(prefix)) ? copy : copy.replaceAll("CodeZero", "Garciloga");
    if (result === undefined || !key) return brand(source);
    return brand(source.match(/^\s*/)?.[0] + result + (source.match(/\s*$/)?.[0] ?? ''));
  };
}

