import LocalizedServer from "../../components/localization/server";
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {prismaSeasonSession,prismaSeasonsEnabled} from '../../../lib/prisma-evolution/narrative/server';
import SeasonPlayer from '../../components/prisma-evolution/season-player';
import '../../design-system/app-components.css';
import styles from './page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Temporadas Prisma · Garciloga',robots:{index:false,follow:false}};

export default async function PrismaSeasons(){
 if(!prismaSeasonsEnabled())notFound();
 if(!(await prismaSeasonSession()))redirect('/login');
 return <LocalizedServer><main className="wrap gx-page gds-app">
  <header className="gx-heading gds-app-heading-row">
   <div><p className="gx-eyebrow">PRISMA · TEMPORADAS</p><h1>Tu trayectoria profesional</h1></div>
   <Link prefetch={false} className="btn secondary" href="/detroid">Volver a Prisma</Link>
  </header>
  <div className={styles.body}><SeasonPlayer/></div>
 </main></LocalizedServer>;
}
