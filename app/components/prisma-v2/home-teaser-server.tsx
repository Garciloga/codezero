import {localeContext} from '../../../lib/localization/server';
import PrismaHomeTeaser from './home-teaser';

/** Portada: primera decisión del simulador v2. Reemplaza al explorador v1 solo en la portada (/experiencia lo conserva). */
export default async function PrismaHomeTeaserServer() {
  const {locale} = await localeContext();
  return <PrismaHomeTeaser locale={locale === 'en' ? 'en' : 'es'}/>;
}
