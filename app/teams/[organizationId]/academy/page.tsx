import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {isUuid,workspaceEnabled} from '../../../../lib/workspace-sandbox';
import {workspaceUser} from '../../../../lib/workspace-server';
import {academyEditor,activityHref} from '../../../../lib/company-academy-server';
import {groupBySection,itemsForMember} from '../../../../lib/company-academy';
export const dynamic='force-dynamic';

/** B3.3 · Academia privada: solo personas activas de la organización (RLS), filtrada por su puesto. */
export default async function CompanyAcademy({params}:{params:Promise<{organizationId:string}>}){
 if(!workspaceEnabled())notFound();
 const {organizationId:org}=await params;if(!isUuid(org))notFound();
 const session=await workspaceUser();if(!session)redirect('/login');
 const [membership,company,academy,items,editor]=await Promise.all([
  session.supabase.from('organization_memberships').select('learning_position_key,member_kind').eq('organization_id',org).eq('user_id',session.user.id).eq('active',true).maybeSingle(),
  session.supabase.from('organizations').select('name,logo_version,cover_version').eq('id',org).eq('active',true).maybeSingle(),
  session.supabase.from('organization_academies').select('title,welcome,accent').eq('organization_id',org).maybeSingle(),
  session.supabase.from('organization_academy_items').select('id,section,kind,activity_id,title,body,url,positions,audience,position').eq('organization_id',org).order('position'),
  academyEditor(org),
 ]);
 if(membership.error||!membership.data||company.error||!company.data)notFound();
 const visible=itemsForMember((items.data??[]) as {id:string;section:string;kind:string;activity_id:number|null;title:string;body:string|null;url:string|null;positions:string[];audience:string}[],membership.data.learning_position_key,membership.data.member_kind==='partner'?'partner':'employee');
 const ids=visible.filter(i=>i.activity_id).map(i=>i.activity_id!);
 const catalog=ids.length?(await session.supabase.from('learning_activity_catalog').select('id,title,content_key').in('id',ids)).data??[]:[];
 const byId=new Map(catalog.map(c=>[c.id,c]));
 const style=academy.data?.accent?{['--company-accent' as string]:academy.data.accent}:undefined;
 return <LocalizedContent><main className="wrap company-academy" style={style}>
  {company.data.cover_version&&<img src={`/api/company/${org}/brand?kind=cover&v=${company.data.cover_version}`} alt="" decoding="async" style={{width:'100%',maxHeight:220,objectFit:'cover',borderRadius:16}}/>}
  <p><span className="pill">{company.data.name} · con Garciloga</span>{membership.data.member_kind==='partner'&&<> <span className="pill">Academia de partners</span></>}</p>
  {company.data.logo_version&&<img src={`/api/company/${org}/brand?kind=logo&v=${company.data.logo_version}`} alt={company.data.name} width={64} height={64} decoding="async" style={{objectFit:'contain'}}/>}
  {academy.data?<><h1>{academy.data.title}</h1><p style={{whiteSpace:'pre-wrap'}}>{academy.data.welcome}</p>
   {groupBySection(visible).map(([section,list])=><section className="card" key={section} style={{marginTop:20}}><h2>{section}</h2><ul>{list.map(i=><li key={i.id} style={{marginBottom:12}}>
    {i.kind==='activity'?<><Link prefetch={false} href={activityHref(org,byId.get(i.activity_id!)?.content_key??'')}>{byId.get(i.activity_id!)?.title??'Actividad del catálogo'}</Link> <span className="pill">Actividad Garciloga</span></>
     :i.kind==='resource'?<><a href={i.url!} target="_blank" rel="noopener noreferrer">{i.title}</a> <span className="pill">Recurso de la empresa</span>{i.body&&<p className="muted">{i.body}</p>}</>
     :<><strong>{i.title}</strong><p style={{whiteSpace:'pre-wrap'}}>{i.body}</p></>}
   </li>)}</ul></section>)}
   {!visible.length&&<p>Tu empresa aún no agregó contenido para tu puesto.</p>}</>
  :<><h1>Academia de {company.data.name}</h1><p>{editor?'Tu academia todavía no está publicada. Puedes prepararla y publicarla cuando esté lista.':'Tu empresa todavía no publica su academia.'}</p></>}
  <p>{editor&&<Link className="btn" href={`/teams/${org}/academy/edit`}>Editar academia</Link>} <Link className="btn secondary" href={`/teams/${org}`}>Volver al equipo</Link></p>
 </main></LocalizedContent>;
}
