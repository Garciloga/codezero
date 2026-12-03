const supportLevels = {
  clarity: 4,
  resolution: 5,
  protocol: 9,
} as const;

type Criterion = keyof typeof supportLevels;

export function qualityTrainingRecommendations(review: Record<Criterion, number>) {
  return (Object.keys(supportLevels) as Criterion[])
    .filter((criterion) => review[criterion] <= 2)
    .sort((left, right) => review[left] - review[right])
    .map((criterion) => ({
      criterion,
      href: `/programas/customer_support#nivel-${supportLevels[criterion]}`,
    }));
}
