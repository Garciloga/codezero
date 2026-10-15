import Link from 'next/link';
import LocalizedContent from '../localization/server';
import type {ReviewQueueFilter} from '../../../lib/review-queue';
export default function ReviewQueueNav({org,selected,counts}:{org:string|null;selected:ReviewQueueFilter;counts:Record<ReviewQueueFilter,number>}){
 const filters=[['pending','Necesitan mi revisión'],['changes','Cambios solicitados'],['reviewed','Con revisión registrada'],['all','Todas las entregas visibles']] as const;
 return <LocalizedContent><section className="card"><h2>Cola de revisión</h2><p>Se muestran primero las entregas más antiguas. Una revisión registrada puede corresponder solo a un paso del flujo.</p>
 <nav aria-label="Filtrar entregas para revisión" style={{display:'flex',flexWrap:'wrap',gap:12}}>{filters.map(([key,label])=>{
  const query=new URLSearchParams({queue:key});if(org)query.set('organization_id',org);
  return <Link key={key} prefetch={false} href={'/role-training/review?'+query.toString()} aria-current={selected===key?'page':undefined} className={'btn '+(selected===key?'':'secondary')} style={{minHeight:44,whiteSpace:'normal',maxWidth:'100%'}}>{label} ({counts[key]})</Link>;
 })}</nav></section></LocalizedContent>;
}
