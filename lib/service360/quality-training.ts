export const QUALITY_TRAINING_LINKS = {
  clarity: "/programas/customer_support#nivel-4",
  resolution: "/programas/customer_support#nivel-5",
  protocol: "/programas/customer_support#nivel-9",
} as const;

type Criterion = keyof typeof QUALITY_TRAINING_LINKS;

export function qualityTrainingRecommendations(review: Record<Criterion, number>) {
  return (Object.keys(QUALITY_TRAINING_LINKS) as Criterion[])
    .filter((criterion) => review[criterion] <= 2)
    .sort((left, right) => review[left] - review[right])
    .map((criterion) => ({
      criterion,
      href: QUALITY_TRAINING_LINKS[criterion],
    }));
}
