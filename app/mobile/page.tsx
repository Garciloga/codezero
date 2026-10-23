import {redirect} from "next/navigation";
import {randomUUID} from "node:crypto";
import {mobileToolboxPaused} from "../../lib/mobile-release";
import {createServerSupabase,getServerUser} from "../../lib/supabase-server";
import {microlearningPlan} from "../../lib/academic-microlearning";
import {validPracticeProgress} from "../../lib/practice-progress";
import MobileToolkit from "./mobile-toolkit";
import "./mobile.css";

export const metadata = {title:"Centro móvil",robots:{index:false,follow:false}};
export const dynamic = "force-dynamic";

export default async function MobilePage() {
  if(mobileToolboxPaused()) redirect("/inicio");
  const {data:{user}} = await getServerUser();
  if(!user) redirect("/login");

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

  return <main className="wrap mobile-lab-page">
    <MobileToolkit accountId={user.id} supportRequestId={randomUUID()} recommendations={recommendations}/>
  </main>;
}
