import Link from "next/link";
import {redirect} from "next/navigation";
import {accountNavigation} from "../../../lib/organization-server";
import {mobileToolboxPaused} from "../../../lib/mobile-release";
import {createServerSupabase,getServerUser} from "../../../lib/supabase-server";
import PocketModules from "../pocket-modules";
import s from "../mobile-workday.module.css";
import "../mobile.css";

export const dynamic="force-dynamic";
export const metadata={title:"Módulos · Garciloga Pocket",robots:{index:false,follow:false}};

export default async function PocketModulos(){
 if(mobileToolboxPaused())redirect("/inicio");
 const {data:{user}}=await getServerUser();
 if(!user)redirect("/login");
 const account=await accountNavigation();
 if(!account||account.profile?.status!=="active")redirect("/profile");
 const organizationId=account.organization?.organization_id??null;
 const paidTimeTracking=organizationId?await (async()=>{
  const supabase=await createServerSupabase();
  const {data,error}=await supabase.rpc("has_module_access",{p_org:organizationId,p_entitlement:"time_tracking"});
  return !error&&data===true;
 })():false;
 return <main className="wrap mobile-lab-page">
  <div className={s.workday}>
   <header className={s.heading}>
    <Link prefetch={false} className={s.backLink} href="/mobile">← Inicio Pocket</Link>
    <p className={s.overline}>GARCILOGA POCKET · ORGANIZA TU ESPACIO</p>
    <h1>Módulos</h1>
    <p>Encuentra las herramientas que necesitas. Los accesos empresariales respetan el plan, tu organización y tus permisos.</p>
   </header>
   <section className={s.modulesSection} aria-label="Explorar módulos de Garciloga">
    <PocketModules organizationId={organizationId} paidTimeTracking={paidTimeTracking} searchable/>
   </section>
  </div>
 </main>;
}
