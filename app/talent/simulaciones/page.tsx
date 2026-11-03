import { notFound } from "next/navigation";
import {
  CASES,
  type CaseKey,
} from "../../../lib/talent/simulations/catalog.ts";
import SimulationStudio from "./studio";
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };
export default function SimulationsPage() {
  if (
    process.env.TALENT_ENABLED !== "1" ||
    process.env.TALENT_SIMULATIONS_ENABLED !== "1" ||
    process.env.TALENT_SIMULATIONS_EDITORIAL_APPROVED !== "1"
  )
    notFound();
  return (
    <SimulationStudio
      cases={Object.entries(CASES).map(([key, c]) => ({
        key: key as CaseKey,
        title: c.title,
      }))}
    />
  );
}
