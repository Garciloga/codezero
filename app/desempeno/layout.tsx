import { redirect } from "next/navigation";
import { createServerSupabase } from "../../lib/supabase-server";
import { notFound } from "next/navigation";
import { performanceReviewsEnabled } from "../../lib/perf/feature";

export default async function PerformanceLayout({ children }: { children: React.ReactNode }) {
  if (!performanceReviewsEnabled()) notFound();
  const supabase = await createServerSupabase();
  const {data:{user}} = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const {data:memberships,error} = await supabase.from("organization_memberships")
    .select("organization_id").eq("user_id",user.id).eq("active",true);
  if (error || !memberships?.length) notFound();
  const access = await Promise.all(memberships.map(m =>
    supabase.rpc("has_module_access",{p_org:m.organization_id,p_entitlement:"performance_reviews"})));
  if (!access.some(result=>result.data===true)) notFound();
  return children;
}
