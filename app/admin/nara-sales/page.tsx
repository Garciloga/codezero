import {notFound} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase} from '../../../lib/admin';
import {operationsStaff} from '../../../lib/operations-server';
import {supportSession} from '../../../lib/support-session';

export const dynamic='force-dynamic';
export const metadata={title:'Nara Sales · Prospección',robots:{index:false,follow:false}};

/** Owner-only, read-only Harkat prospect view. No Apollo API or message sending. */
export default async function NaraSalesPage(){
  if(process.env.GARCILOGA_NARA_SALES_READONLY_ENABLED!=='1')notFound();
  const staff=await operationsStaff();
  if(!staff||staff.profile.role!=='owner'||await supportSession())notFound();
  const admin=createAdminSupabase();
  const {data,error}=await admin.from('crm_accounts')
    .select('id,name,stage,source,next_step,crm_contacts(id,full_name,email,phone)')
    .eq('source','outbound').order('created_at',{ascending:false}).limit(100);
  if(error)throw Error('NARA_SALES_READ_UNAVAILABLE');
  const accounts=data??[];
  const contactCount=accounts.reduce((n,a)=>n+(a.crm_contacts?.length??0),0);
  return <main className="wrap" style={{maxWidth:1200,margin:'0 auto',padding:'32px 20px'}}>
    <header style={{marginBottom:24}}>
      <p style={{letterSpacing:2,textTransform:'uppercase',fontSize:12}}>Garciloga · Área privada del propietario</p>
      <h1 style={{fontSize:'clamp(1.75rem,4vw,2.75rem)',margin:'8px 0'}}>Nara Sales · Prospectos</h1>
      <p>Lista de trabajo conectada a Harkat. Lectura únicamente: ningún contacto de esta pantalla recibe correos automáticamente.</p>
      <p><Link href="/admin/crm">Abrir Harkat CRM</Link></p>
    </header>
    <section aria-label="Estado del piloto" style={{display:'flex',flexWrap:'wrap',gap:14,marginBottom:24}}>
      <div style={{padding:18,border:'1px solid var(--border,#9aa)',borderRadius:14,minWidth:180}}>
        <div>Empresas prospectadas</div><strong style={{fontSize:30}}>{accounts.length}</strong>
      </div>
      <div style={{padding:18,border:'1px solid var(--border,#9aa)',borderRadius:14,minWidth:180}}>
        <div>Contactos encontrados</div><strong style={{fontSize:30}}>{contactCount}</strong>
      </div>
      <div style={{padding:18,border:'1px solid var(--border,#9aa)',borderRadius:14,minWidth:180}}>
        <div>Estado del envío</div><strong>Desactivado</strong>
      </div>
    </section>
    <section aria-label="Empresas y contactos">
      <h2>Cola de investigación</h2>
      <p>Los correos y teléfonos son canales públicos de negocio; no equivalen a personas verificadas, consentimiento ni mensajes enviados.</p>
      {accounts.length===0?<p>No hay cuentas outbound registradas.</p>:
        <div style={{display:'grid',gap:16}}>{accounts.map(a=><article key={a.id} style={{padding:18,border:'1px solid var(--border,#9aa)',borderRadius:14}}>
          <h3 style={{margin:'0 0 5px'}}>{a.name}</h3>
          <p style={{margin:'0 0 12px'}}>Etapa: {a.stage==='lead'?'Prospecto sin contactar':a.stage}</p>
          {a.next_step&&<p>{a.next_step}</p>}
          <ul>{(a.crm_contacts??[]).map(c=><li key={c.id}>
            {c.full_name??'Canal empresarial'} · {c.email??c.phone??'Sin dato de contacto'}
          </li>)}</ul>
        </article>)}</div>}
    </section>
  </main>;
}
