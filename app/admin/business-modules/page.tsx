import Link from 'next/link';
import {redirect,notFound} from 'next/navigation';
import {createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../lib/admin';
import {saveBusinessModuleAccess} from './actions';
import styles from './business-modules.module.css';
import { Button, Checkbox, TextField } from "../../ui";

export const dynamic='force-dynamic';
export const metadata={title:'Autorización de módulos empresariales · Garciloga',robots:{index:false,follow:false}};
export default async function BusinessModuleAdmin({searchParams}:{searchParams:Promise<{error?:string;saved?:string}>}){
 const session=await createServerSupabase();
 const {data:{user}}=await session.auth.getUser();
 if(!user)redirect('/login');
 try{await requireOwner(user.id);}catch{notFound();}
 const admin=createAdminSupabase();
 const [{data:orgs,error:e1},{data:permissions,error:e2},{data:audit,error:e3}]=await Promise.all([
  admin.from('organizations').select('id,name,active').eq('active',true).order('name').limit(300),
  admin.from('business_module_entitlements').select('organization_id,operations_enabled,intelligence_enabled,approved_at,note').limit(500),
  admin.from('business_module_entitlement_audit').select('id,organization_id,old_operations,new_operations,old_intelligence,new_intelligence,changed_at').order('changed_at',{ascending:false}).limit(30)
 ]);
 if(e1||e2||e3)throw Error('BUSINESS_ENTITLEMENTS_UNAVAILABLE');
 const search=await searchParams;
 const opsOn=process.env.GARCILOGA_BUSINESS_OPERATIONS_ENABLED==='1';
 const biOn=process.env.GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED==='1';
 const records=new Map((permissions??[]).map(x=>[x.organization_id,x]));
 return <main className={`wrap ${styles.page}`}>
  <header className="gx-heading"><p className="gx-eyebrow"><Link href="/admin">Administración</Link></p><h1>Módulos empresariales por cliente</h1>
   <p>Solo el propietario de Garciloga autoriza el acceso. No se generan cargos ni se modifican suscripciones.</p></header>
  {search.saved==='1'&&<p role="status">Autorización registrada con auditoría.</p>}
  {search.error&&<p role="alert">No se guardó el cambio. Comprueba los campos y la empresa.</p>}
  <section className="card"><h2>Puertas de publicación global</h2>
   <p>Business Operations: <strong>{opsOn?'Activado en este entorno':'Inactivo'}</strong> · Business Intelligence: <strong>{biOn?'Activado en este entorno':'Inactivo'}</strong>.</p>
   <p>Una empresa necesita tanto la puerta global como su autorización individual. Esta pantalla nunca enciende el interruptor global.</p>
  </section>
  <section className={styles.organizations} aria-label="Autorizaciones por cliente">
  {(orgs??[]).map(org=>{const p=records.get(org.id);return <div key={org.id} className="card">
    <h2 translate="no">{org.name}</h2>
    <p>Business Operations: {p?.operations_enabled?'Autorizado':'Sin autorización'} · Business Intelligence: {p?.intelligence_enabled?'Autorizado':'Sin autorización'}</p>
    <form action={saveBusinessModuleAccess} className={styles.form}>
     <input type="hidden" name="organization_id" value={org.id}/>
     <Checkbox defaultSelected={p?.operations_enabled??false} name="operations_enabled">Autorizar Business Operations</Checkbox>
     <Checkbox defaultSelected={p?.intelligence_enabled??false} name="intelligence_enabled">Autorizar Business Intelligence</Checkbox>
     <TextField label="Justificación y aprobación explícita" name="reason" maxLength={500} minLength={8} placeholder="Cliente piloto aprobado, sin cobros automáticos" isRequired />
     <Button type="submit">Guardar autorización</Button>
    </form>
    {p?.approved_at&&<small>Última aprobación: {new Date(p.approved_at).toLocaleDateString('es-MX')}</small>}
   </div>;})}
  </section>
  <section className="card"><h2>Auditoría reciente</h2>
   {(audit??[]).length?<ul className={styles.audit}>{(audit??[]).map(item=><li key={item.id}>
    {orgs?.find(x=>x.id===item.organization_id)?.name??'Organización'} · {new Date(item.changed_at).toLocaleString('es-MX')} ·
    Operations {String(item.old_operations)} → {String(item.new_operations)} ·
    Intelligence {String(item.old_intelligence)} → {String(item.new_intelligence)}
   </li>)}</ul>:<p className="gds-empty-inline">Todavía no hay activaciones.</p>}
  </section>
 </main>;
}
