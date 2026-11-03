import {notFound,redirect} from 'next/navigation';
import PositionTreePanel from '../../components/prisma-evolution/position-tree-panel';
import {positionSession,positionTreesEnabled} from '../../../lib/prisma-evolution/position-server';
import {POSITION_TREE_KEYS} from '../../../lib/prisma-evolution/position-trees';
import type {CareerPositionKey} from '../../../lib/career-guidance';

export const dynamic='force-dynamic';
export const metadata={title:'Árbol del puesto · Garciloga',robots:{index:false,follow:false}};

export default async function PositionTreePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!positionTreesEnabled())notFound();
 const q=await searchParams,p=typeof q.position==='string'?q.position:'',id=typeof q.id==='string'?q.id:'';
 if(!(POSITION_TREE_KEYS as readonly string[]).includes(p)||!/^[a-zA-Z0-9_-]{1,100}$/.test(id))notFound();
 const s=await positionSession(p as CareerPositionKey);if(!s)redirect('/login');
 let view;try{view=await s.tree(id,12);}catch{notFound();}
 return <main style={{maxWidth:'72rem',margin:'0 auto',padding:'1rem clamp(1rem,3vw,2rem)'}}><PositionTreePanel view={view}/></main>;
}
