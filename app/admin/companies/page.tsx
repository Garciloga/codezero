import styles from './companies.module.css';
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {createAdminSupabase,requireAdmin} from '../../../lib/admin';
import {getServerUser} from '../../../lib/supabase-server';
import LocalizedContent from '../../components/localization/server';
import { Button, DatePicker, Select, TextField } from "../../ui";
const issueText:Record<string,string>={
 saved:'Cambios guardados.',
 invalid_contract:'No se creó la organización. La vigencia debe ser válida y estar vigente; el responsable debe tener una cuenta activa con ese correo verificado.',
 duplicate_reference:'No se creó la organización. La referencia del contrato ya está registrada; utiliza una referencia única de una compra o contrato confirmado.',
 unauthorized:'No se creó la organización: permisos administrativos insuficientes.',
 failed:'No se pudo guardar. Comprueba que el correo del responsable corresponda a una cuenta activa y verificada, la referencia sea única y la vigencia sea válida.'
};
export default async function CompanyAdmin({searchParams}:{searchParams:Promise<{result?:string}>}){
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');try{await requireAdmin(user.id);}catch{redirect('/dashboard');}
 const {data:companies,error}=await createAdminSupabase().from('organizations').select('id,name,organization_contracts(reference,seat_limit,plan_name,valid_until,active)').order('name');
 const {data:freeOrganizations}=await createAdminSupabase().from('free_organizations').select('id,name,owner_id,created_at').eq('active',true).order('created_at',{ascending:false}).limit(100);
 const {data:founderOrgs}=await createAdminSupabase().from('platform_internal_organizations').select('organization_id').eq('enabled',true);
 const internalIds=new Set((founderOrgs??[]).map(x=>x.organization_id));
 if(error)throw Error('COMPANY_DATA_UNAVAILABLE');
 const fields=(contract?:any)=><><TextField label="Referencia del contrato o compra confirmada" name="reference" maxLength={200} minLength={3} defaultValue={contract?.reference??''} isRequired /><TextField label="Asientos contratados" name="seats" defaultValue={contract?.seat_limit??1} isRequired inputMode="numeric" /><Select label="Plan" name="plan" defaultValue={contract?.plan_name??'enterprise'} options={[{ id: "starter", label: "Starter" }, { id: "pro", label: "Pro" }, { id: "enterprise", label: "Enterprise" }]} /><DatePicker label="Vigencia (último día incluido)" name="valid_until" defaultValue={contract?.valid_until?.slice(0,10)} mark="required" /></>;
 return <LocalizedContent><main className={`wrap ${styles.page}`}><header className="gx-heading"><h1>Compañías y contratos</h1></header><Link prefetch={false} href="/admin">Administración</Link><p><Link prefetch={false} className="btn" href="/admin/companies/setup">Crear con contrato</Link> <Link prefetch={false} className="btn secondary" href="/organizations/free">Crear mi organización gratuita</Link></p><p>Registra únicamente asientos de una compra o contrato confirmado. Esta pantalla no realiza cobros ni cambia precios. El responsable debe tener una cuenta con correo verificado. El operador no se añade a la compañía.</p>{(await searchParams).result&&<p role="status">{issueText[(await searchParams).result!]??issueText.failed}</p>}
 <section className="card"><h2>Dar de alta una compañía contratada</h2><form action="/api/company/manage" method="post"><input type="hidden" name="action" value="contract_create"/><TextField label="Nombre de compañía" name="name" maxLength={120} minLength={2} isRequired /><TextField label="Correo del responsable (cuenta existente y verificada)" name="owner_email" maxLength={200} defaultValue={user.email??''} isRequired type="email" />{fields()}<Button type="submit">Crear compañía y contrato</Button></form></section>
 <section className="card"><h2>Organizaciones gratuitas</h2>
  <p>Estas empresas no tienen contrato, facturación ni permisos empresariales de pago. La cuenta responsable administra su directorio e invitaciones.</p>
  {freeOrganizations?.length?<ul>{freeOrganizations.map(f=><li key={f.id}>
   <span translate="no">{f.name}</span> · Creada el {new Date(f.created_at).toLocaleDateString('es-MX')}
   {f.owner_id===user.id&&<> · <Link href={'/organizations/free/'+f.id}>Administrar mi espacio gratuito</Link></>}
  </li>)}</ul>:<p className="gds-empty-inline">Sin organizaciones gratuitas registradas.</p>}
 </section>
 {companies?.map(c=>{const contract=Array.isArray(c.organization_contracts)?c.organization_contracts[0]:c.organization_contracts;
 if(internalIds.has(c.id))return <section key={c.id} className="card">
  <h2 translate="no">{c.name} · Empresa interna Enterprise</h2>
  <p>Organización de la plataforma sin facturación ni límite comercial de empleados. Los permisos internos no se modifican mediante contratos de cliente.</p>
  <Link className="btn" href={'/teams/'+c.id}>Abrir mi organización</Link>
  {' '}<Link className="btn secondary" href={'/teams/'+c.id+'/settings'}>Administrar integrantes y equipos</Link>
 </section>;
 return <section className="card" key={c.id}><h2 translate="no">{c.name}</h2><form action="/api/company/manage" method="post"><input type="hidden" name="action" value="contract_update"/><input type="hidden" name="organization_id" value={c.id}/>{fields(contract)}<label><input name="active" type="checkbox" value="1" defaultChecked={contract?.active??true}/>Contrato activo</label><Button type="submit">Actualizar contrato</Button></form><p><Link prefetch={false} href={'/admin/companies/setup?organization_id='+c.id}>Retomar configuración</Link></p><Link prefetch={false} href={'/admin/companies/'+c.id+'/invite'}>Invitar como administrador de plataforma</Link></section>;})}
 </main></LocalizedContent>;
}
