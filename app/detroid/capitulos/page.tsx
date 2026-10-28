import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {detroidEnabled,personalDetroidSession} from '../../../lib/detroid/server';
export const dynamic='force-dynamic';
export const metadata={title:'Capítulos Prisma · Garciloga',robots:{index:false,follow:false}};
export default async function PrismaChapters(){
 if(!detroidEnabled())notFound();const session=await personalDetroidSession();if(!session)redirect('/login');
 const progress=await session.campaign();
 return <main className="wrap"><h1>Capítulos Prisma</h1><p>Completar un caso guarda tu recorrido. No concede una certificación profesional.</p>
 <Link href="/detroid/experiencia">Mis intentos y resultados</Link>
 {progress.chapters.map(chapter=><section className="card" key={chapter.chapter} style={{marginBlock:16}}><h2>{chapter.title}</h2>
  <p>{chapter.completed?'Capítulo completado; puedes repetirlo.':chapter.unlocked?'Disponible para comenzar.':'Completa el capítulo anterior para continuar.'}</p>
  {chapter.unlocked&&<Link className="btn" href={'/detroid?chapter='+chapter.chapter}>{chapter.completed?'Repetir capítulo':'Comenzar capítulo'}</Link>}
 </section>)}
 <p>Los capítulos pendientes de publicación o fuera de tu plan no están disponibles.</p></main>;
}
