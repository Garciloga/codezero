import LocalizedContent from '../components/localization/server';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {getServerUser,createServerSupabase} from '../../lib/supabase-server';
import {suiteModulesEnabled} from '../../lib/suite/modules-server';
import {moduleLicenseActive} from '../../lib/suite/modules';
export default async function MyModules(){
 if(!suiteModulesEnabled())notFound();const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const db=await createServerSupabase();const profile=await db.from('profiles').select('status,plan_name').eq('id',user.id).single();if(profile.error||profile.data.status!=='active')notFound();
 const [catalog,owned,included,memberships]=await Promise.all([db.from('addons').select('key,label,description,entry_path,audience'),db.from('account_addons').select('addon_key,catalog_key,status,paid_until,grant_source').eq('user_id',user.id),db.from('plan_addon_inclusions').select('addon_key').eq('plan_name',profile.data.plan_name),db.from('organization_memberships').select('organization_id,display_name').eq('user_id',user.id).eq('active',true)]);
 if([catalog,owned,included,memberships].some(r=>r.error))return <LocalizedContent><main className="wrap"><h1>Mis módulos y licencias</h1><p role="alert">No pudimos consultar tus módulos. Intenta de nuevo.</p></main></LocalizedContent>;
 const available=new Set(included.data?.filter(i=>catalog.data?.some(c=>c.key===i.addon_key&&c.audience!=='organization')).map(i=>i.addon_key));const product=(key:string)=>catalog.data?.find(c=>c.key===key);
 return <LocalizedContent><main className="wrap"><h1>Mis módulos y licencias</h1><p>Los módulos complementan tu plan. Abrir una herramienta conserva sus controles de permisos, privacidad y disponibilidad.</p><p><Link href="/modules">Explorar módulos</Link> · <Link href="/profile">Cuenta y facturación</Link></p>
 <section className="grid grid2">{owned.data?.map(a=>{const item=product(a.catalog_key??a.addon_key),active=moduleLicenseActive(a.status,a.paid_until,a.grant_source);return <article className="card" key={a.addon_key}><h2>{item?.label??a.addon_key}</h2><p>{active?'Acceso activo':a.status==='active'?'Vigencia finalizada':'Acceso '+a.status}</p><p>{a.grant_source==='manual'?'Concesión expresa de Garciloga':'Contrato existente'} · {a.paid_until?new Date(a.paid_until).toLocaleDateString('es-MX'):'Vigencia según tu contrato'}</p>{active&&item?.entry_path&&<Link className="btn" href={item.entry_path}>Abrir módulo</Link>}</article>;})}
 {[...available].filter(key=>!owned.data?.some(a=>(a.catalog_key??a.addon_key)===key)).map(key=>{const item=product(key);return <article className="card" key={key}><h2>{item?.label??key}</h2><p>Incluido en tu plan.</p>{item?.entry_path&&<Link className="btn" href={item.entry_path}>Abrir módulo</Link>}</article>;})}</section>
 {!owned.data?.length&&!included.data?.length&&<p className="gds-empty-inline">No hay complementos registrados en esta vista. Conservas las funciones incluidas en tu plan y los accesos anteriores.</p>}
 <section className="card"><h2>Módulos de mis empresas</h2>{memberships.data?.map(m=><p key={m.organization_id}><Link href={'/teams/'+m.organization_id+'/modules'}>Ver licencias empresariales · {m.display_name}</Link> · <Link href={'/teams/'+m.organization_id+'/capabilities'}>Explorar funciones</Link></p>)}{!memberships.data?.length&&<p className="gds-empty-inline">No hay empresas activas vinculadas.</p>}</section></main></LocalizedContent>;
}
