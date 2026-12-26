import LocalizedServer from "../../../components/localization/server";
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import EnterpriseLiveLicenseSeats from './license-seats';
import styles from '../licensing.module.css';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
export const dynamic='force-dynamic';
export const metadata={title:'Licencias Enterprise Modular | Garciloga',robots:{index:false,follow:false}};
export default async function EnterpriseLicenses({params}:{
 params:Promise<{organizationId:string}>
}){
 const {organizationId}=await params;
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)notFound();
 const [grants,members,seats]=await Promise.all([
  ctx.supabase.from('enterprise_live_license_grants')
   .select('entitlement_key,quantity,paid_until,order_id')
   .eq('organization_id',organizationId).eq('status','active').gt('paid_until',new Date().toISOString()).limit(100),
  ctx.supabase.from('organization_memberships')
   .select('user_id,role').eq('organization_id',organizationId).eq('active',true).limit(1000),
  ctx.supabase.from('enterprise_live_license_seats')
   .select('entitlement_key,user_id,order_id').eq('organization_id',organizationId).limit(1000)
 ]);
 const ok=!grants.error&&!members.error&&!seats.error;
 return <LocalizedServer><main className={`wrap gds-app ${styles.page}`}>
  <header className={`gx-heading ${styles.header}`}><p className="gx-eyebrow" translate="no">{ctx.company.name}</p><h1>Licencias Enterprise Modular</h1><p>Solo administradores y propietarios.</p></header>
  {!ok?<p className="gds-callout" role="status">Los datos de licencias no están disponibles. No se modificó ningún permiso.</p>:
   <EnterpriseLiveLicenseSeats organizationId={organizationId}
    grants={grants.data??[]} members={members.data??[]} assignments={seats.data??[]}/>}
 </main></LocalizedServer>;
}
