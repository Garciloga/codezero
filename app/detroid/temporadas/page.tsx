import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {prismaSeasonSession,prismaSeasonsEnabled} from '../../../lib/prisma-evolution/narrative/server';
import SeasonPlayer from '../../components/prisma-evolution/season-player';
import styles from './page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Temporadas Prisma · Garciloga',robots:{index:false,follow:false}};

export default async function PrismaSeasons(){
 if(!prismaSeasonsEnabled())notFound();
 const session=await prismaSeasonSession();if(!session)redirect('/login');
 const en=session.locale==='en';
 return <main className={styles.page}>
  <header className={styles.header}><p>{en?'PRISMA · SEASONS':'PRISMA · TEMPORADAS'}</p><h1>{en?'Your professional journey':'Tu trayectoria profesional'}</h1><Link prefetch={false} className={styles.back} href="/detroid">{en?'← Back to Prisma':'← Volver a Prisma'}</Link></header>
  <SeasonPlayer locale={session.locale}/>
 </main>;
}
