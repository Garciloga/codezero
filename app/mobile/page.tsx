import {redirect} from "next/navigation";
import {randomUUID} from "node:crypto";
import {mobileToolboxPaused} from "../../lib/mobile-release";
import {accountNavigation} from "../../lib/organization-server";
import {readPocketWorkforceAccess} from "../../lib/pocket/workforce-access";
import MobileWorkday from "./mobile-workday";
import {createServerSupabase,getServerUser} from "../../lib/supabase-server";
import {microlearningPlan} from "../../lib/academic-microlearning";
import {validPracticeProgress} from "../../lib/practice-progress";
import MobileToolkit from "./mobile-toolkit";
import MobilePushSettings from "./mobile-push-settings";
import MobileWidgetSettings from "./mobile-widget-settings";
import MobileFormalEvidence,{type EvidenceSubmission} from "./mobile-formal-evidence";
import {mobilePushEnabled} from "../../lib/mobile-push";
import {mobileWidgetEnabled} from "../../lib/mobile-widget";
import {mobileEvidenceEnabled} from "../../lib/mobile-evidence";
import "./mobile.css";

export const metadata = {title:"Garciloga · Mi día",robots:{index:false,follow:false}};
export const dynamic = "force-dynamic";

export default async function MobilePage() {
  if(mobileToolboxPaused()) redirect("/inicio");
  const {data:{user}} = await getServerUser();
  if(!user) redirect("/login");
  const account=await accountNavigation();
  if(!account||account.profile?.status!=="active") redirect("/profile");
  const organizationId=account.organization?.organization_id??null;
  const organizationName=account.organization?.name??null;
  // All three loaders follow the same authenticated, active-account gate.
  const [access,recommendations,submissions]=await Promise.all([
    readPocketWorkforceAccess(organizationId),
    (async()=>{
      // Reuse the user's own RLS-scoped practice data. This is not a competency
      // assessment or an enterprise role assignment; failures fall back to guides.
      let recommendations: Array<{
        label:string;objective:string;example:string;reflection:string;
        sampleId:string;reason:string;
      }> = [];
      try {
        const supabase = await createServerSupabase();
        const {data,error} = await supabase
          .from("private_practice_progress")
          .select("progress")
          .eq("user_id",user.id)
          .limit(1)
          .maybeSingle();
        if(!error && data && validPracticeProgress(data.progress)) {
          recommendations = microlearningPlan(data.progress.role,data.progress.passed,3)
            .map(({label,objective,example,reflection,sampleId,reason}) =>
              ({label,objective,example,reflection,sampleId,reason}));
        }
      } catch {
        // Optional recommendations must never block the authenticated workspace.
      }
      return recommendations;
    })(),
    (async()=>{
      // PR #220 · M3/M12: the person's own recent submissions (RLS), with review state and attached evidence.
      let submissions:EvidenceSubmission[]|null=null;
      if(mobileEvidenceEnabled()){
        try{
          const supabase=await createServerSupabase();
          const subs=await supabase.from("learning_practice_submissions").select("id,created_at,activity_id,learning_activity_catalog(title)").eq("user_id",user.id).order("created_at",{ascending:false}).limit(20);
          const ids=(subs.data??[]).map(s=>s.id);
          const [reviews,evidence]=ids.length?await Promise.all([
            supabase.from("learning_evidence_history").select("submission_id").in("submission_id",ids).in("review_source",["manager","admin"]),
            supabase.from("learning_mobile_evidence").select("id,submission_id,kind,created_at").in("submission_id",ids).is("withdrawn_at",null),
          ]):[{data:[],error:null},{data:[],error:null}];
          if(!subs.error&&!reviews.error&&!evidence.error){
            const reviewed=new Set((reviews.data??[]).map(r=>r.submission_id));
            submissions=(subs.data??[]).map(s=>{const cat=s.learning_activity_catalog as unknown as {title?:string}|{title?:string}[]|null;const title=(Array.isArray(cat)?cat[0]?.title:cat?.title)??"Práctica";
              return {id:s.id,created_at:s.created_at,title,reviewed:reviewed.has(s.id),evidence:(evidence.data??[]).filter(e=>e.submission_id===s.id).map(({id,kind,created_at})=>({id,kind,created_at}))};});
          }
        }catch{/* the section shows its own error state */}
      }
      return submissions;
    })(),
  ]);
  const {paidTimeTracking,canViewTimeTracking,canViewTimeOff,canRequestTimeOff,canManageTimeOff}=access;

  return <main className="wrap mobile-lab-page">
    <MobileWorkday organizationId={organizationId} userId={user.id} organizationName={organizationName} paidTimeTracking={paidTimeTracking} canViewTimeTracking={canViewTimeTracking} canViewTimeOff={canViewTimeOff} canRequestTimeOff={canRequestTimeOff} canManageTimeOff={canManageTimeOff} firstName={account.profile?.full_name?.trim().split(/\s+/)[0]||"de nuevo"}/>
    <details className="mobile-pocket-auxiliary">
      <summary><span><strong>Pulso · Acciones rápidas</strong><small>Cámara, QR, voz y prácticas de 3 minutos</small></span><span aria-hidden="true">⌄</span></summary>
      <div className="mobile-pocket-auxiliary-body">
        <MobileToolkit accountId={user.id} supportRequestId={randomUUID()} recommendations={recommendations}/>
      </div>
    </details>
    {mobilePushEnabled()&&<MobilePushSettings/>}
    {mobileWidgetEnabled()&&<MobileWidgetSettings/>}
    {mobileEvidenceEnabled()&&(submissions?<MobileFormalEvidence submissions={submissions}/>:<section className="card"><h2>Entregar evidencia de una práctica</h2><p role="alert">No pudimos cargar tus entregas. Inténtalo de nuevo.</p></section>)}
  </main>;
}
