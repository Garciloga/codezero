import {notFound} from 'next/navigation';
import {prismaPositionQaSession} from '../../../lib/prisma-evolution/position-content/qa-server';
import {positionTreeManifest} from '../../../lib/prisma-evolution/position-trees';
import PositionQaPlayer from '../../components/prisma-evolution/position-qa-player';

export const dynamic = 'force-dynamic';
export const metadata = {title:'Prisma Evolution 2.0 · Laboratorio QA · Garciloga',robots:{index:false,follow:false}};

export default async function PositionQaPage(){
  const session = await prismaPositionQaSession();
  if(!session)notFound();
  // Public content details (including future titles) never reach the browser.
  const positions = positionTreeManifest().map(row=>({key:row.position,label:row.name}));
  return <main className="wrap" style={{maxWidth:1400,paddingBlock:'2rem'}}>
    <header style={{marginBottom:'1.5rem'}}>
      <p style={{fontWeight:700,letterSpacing:'.09em'}}>GARCILOGA · PRISMA EVOLUTION 2.0</p>
      <h1>Laboratorio de árboles por puesto</h1>
      <p>16 posiciones con 72 capítulos por recorrido: 36 transversales y 36 especializados; 12 meses complementarios. Acceso exclusivo de QA.</p>
    </header>
    <PositionQaPlayer positions={positions}/>
  </main>;
}
