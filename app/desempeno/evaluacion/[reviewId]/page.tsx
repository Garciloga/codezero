import { notFound } from "next/navigation";
import { createServerSupabase } from "../../../../lib/supabase-server";
import { ReviewForm } from "../../_components/ReviewForm";
import type { Review } from "../../../../lib/perf/types";

export default async function EvaluacionPage({ params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  const supabase = await createServerSupabase();

  const { data: review } = await supabase
    .from("perf_reviews")
    .select("id, organization_id, cycle_id, subject_id, reviewer_id, kind, position_key, state, overall_comment, submitted_at, perf_review_scores(competency_key, weight, required_level, score, comment)")
    .eq("id", reviewId)
    .maybeSingle<Review>();
  if (!review) notFound(); // RLS: si no puedes verla, no existe para ti

  const { data: subject } = await supabase
    .from("organization_memberships")
    .select("display_name")
    .eq("organization_id", review.organization_id)
    .eq("user_id", review.subject_id)
    .maybeSingle();

  return (
    <main className="p-4 sm:p-6">
      <ReviewForm review={review} subjectName={subject?.display_name ?? "Colaborador"} />
    </main>
  );
}
