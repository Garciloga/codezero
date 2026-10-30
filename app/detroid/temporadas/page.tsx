import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {prismaSeasonSession,prismaSeasonsEnabled} from '../../../lib/prisma-evolution/narrative/server';
import SeasonPlayer from '../../components/prisma-evolution/season-player';
import styles from './page.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Temporadas Prisma · Garciloga',robots:{index:false,follow:false}};

export default async function PrismaSeasons(){
 if(!prismaSeasonsEnabled())notFound();
 if(!(await prismaSeasonSession()))redirect('/login');
 return <main className={styles.page}>
  <header className={styles.header}><p>PRISMA · TEMPORADAS</p><h1>Tu trayectoria profesional</h1><Link prefetch={false} className={styles.back} href="/detroid">← Volver a Prisma</Link></header>
  <SeasonPlayer/>
 </main>;
}
