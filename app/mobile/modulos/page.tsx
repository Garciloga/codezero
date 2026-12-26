import Link from "next/link";
import {redirect} from "next/navigation";
import {accountNavigation} from "../../../lib/organization-server";
import {readPocketWorkforceAccess} from "../../../lib/pocket/workforce-access";
import {mobileToolboxPaused} from "../../../lib/mobile-release";
import {createServerSupabase,getServerUser} from "../../../lib/supabase-server";
import {localeContext} from "../../../lib/localization/server";
import {modulesText} from "../../../lib/horizonte/modules";
import PocketModules from "../pocket-modules";
import s from "../mobile-workday.module.css";
import "../mobile.css";

export const dynamic="force-dynamic";
export async function generateMetadata(){
 const {locale}=await localeContext();
 return {title:modulesText(locale)("Módulos · Garciloga Pocket"),robots:{index:false,follow:false}};
}

export default async function PocketModulos(){
 if(mobileToolboxPaused())redirect("/inicio");
 const {data:{user}}=await getServerUser();
 if(!user)redirect("/login");
 const account=await accountNavigation();
 if(!account||account.profile?.status!=="active")redirect("/profile");
 const organizationId=account.organization?.organization_id??null;
 const [workforce,inventoryAssets,inventoryOperations]=await Promise.all([
  readPocketWorkforceAccess(organizationId),
  organizationId?createServerSupabase().then(async supabase=>{
   const {data}=await supabase.rpc("inventory_module_access",{p_org:organizationId,p_scope:"assets"});
   return data===true;
  }):false,
  organizationId?createServerSupabase().then(async supabase=>(await supabase.rpc("inventory_module_access",{p_org:organizationId,p_scope:"operations"})).data===true):false,
 ]);
 const tr=modulesText((await localeContext()).locale);
 return <main className="wrap mobile-lab-page" data-hz-clean>
  <div className={s.workday}>
   <header className={s.heading}>
    <Link prefetch={false} className={s.backLink} href="/mobile"><span aria-hidden="true">←</span> {tr("Inicio Pocket")}</Link>
    <p className={s.overline}>{tr("Garciloga Pocket · Organiza tu espacio")}</p>
    <h1>{tr("Módulos")}</h1>
    <p>{tr("Encuentra las herramientas que necesitas. Los accesos empresariales respetan el plan, tu organización y tus permisos.")}</p>
   </header>
   <section className={s.modulesSection} aria-label={tr("Explorar módulos de Garciloga")}>
    <PocketModules organizationId={organizationId} {...workforce} inventoryAssets={inventoryAssets} inventoryOperations={inventoryOperations} searchable/>
   </section>
  </div>
 </main>;
}
