import { notFound } from "next/navigation";
import { performanceReviewsEnabled } from "../../lib/perf/feature";

export default function PerformanceLayout({ children }: { children: React.ReactNode }) {
  if (!performanceReviewsEnabled()) notFound();
  return children;
}
