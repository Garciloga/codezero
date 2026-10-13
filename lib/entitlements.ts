import { createServerSupabase } from "./supabase-server";
import {billingEnforcementEnabled,resolvePersonalBillingAccess} from "./garciloga-billing-policy";
import {effectiveLearningPlan} from "./company-learning-server";
import { createAdminSupabase } from "./admin";

export async function getEntitlements(userId: string) {
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("account_entitlements")
    .select("*")
    .eq("user_id", userId)
    .single();

  if (error) throw error;
  if (!billingEnforcementEnabled()) return data;
  // This is a display/server quota snapshot only; the database quota RPC needs
  // a separate atomic subscription-period gate before production activation.
  const {data:profile,error:profileError}=await supabase
    .from("profiles")
    .select("status, role, plan_name, billing_status, stripe_subscription_id, paid_access_until" as "status, role, plan_name, billing_status, stripe_subscription_id")
    .eq("id",userId).single();
  if(profileError || !profile)throw new Error("BILLING_ENTITLEMENT_UNAVAILABLE");
  const personal=resolvePersonalBillingAccess(profile).effectivePlan;
  const effective=await effectiveLearningPlan(userId,personal);
  const {data:plan,error:planError}=await supabase.from("plans")
    .select("exercise_limit, exam_limit, ai_query_limit, project_limit")
    .eq("name",effective).single();
  if(planError||!plan)throw new Error("PLAN_LIMITS_UNAVAILABLE");
  return {...data,plan_name:effective,...plan};
}

/**
 * Server-side quota gate.
 * IMPORTANT: call this from trusted server code before consuming a metered action.
 */
export async function consumeQuota(
  userId: string,
  metric: "exercises" | "exams" | "ai_queries" | "projects",
  amount = 1
) {
  const supabase = createAdminSupabase();
  const { data, error } = await supabase.rpc("consume_quota", {
    p_user_id: userId,
    p_metric: metric,
    p_amount: amount
  });
  if (error) throw error;
  return data as { allowed: boolean; used: number; limit: number; remaining: number };
}



export async function releaseQuota(
  userId: string,
  metric: "exercises" | "exams" | "ai_queries" | "projects",
  amount = 1
) {
  const supabase = createAdminSupabase();
  const { error } = await supabase.rpc("release_quota", {
    p_user_id: userId,
    p_metric: metric,
    p_amount: amount
  });
  if (error) throw error;
}
