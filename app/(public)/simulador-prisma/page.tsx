import {localeContext} from '../../../lib/localization/server';
import {publicMetadata} from '../../../lib/public-metadata';
import PrismaSimulator from '../../components/prisma-v2/simulator';
import '../../design-system/app-components.css';

export function generateMetadata(){
 return publicMetadata(
  'Simulador Prisma · Decisiones de Customer Success',
  'Practica decisiones difíciles de Customer Success con consecuencias a corto y largo plazo. Casos ficticios; no guarda progreso ni otorga certificados.',
  '/simulador-prisma');
}

export default async function SimuladorPrisma(){
 const {locale}=await localeContext();
 return <main className="wrap gds-app">
  <PrismaSimulator locale={locale==='en'?'en':'es'}/>
 </main>;
}
