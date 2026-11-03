import es from './es.json';
import en from './en.json';
import pt from './pt.json';
import fr from './fr.json';
import type {Locale} from './policy';
export type CommercialCopy = typeof es;
const messages:Record<Locale,CommercialCopy>={es,en,pt,fr};
export const commercialCopy=(locale:Locale):CommercialCopy=>messages[locale]??es;
export const SERVICE_NAMES=['Talent Search','Talent Assessment','Talent Intelligence','Talent Development','Talent Advisory','Talent Success','Employer Brand Studio'] as const;
