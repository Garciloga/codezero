import { notFound } from "next/navigation";
import { screeningBackgroundEnabled } from "../../lib/screening/feature";

export default function ScreeningLayout({ children }: { children: React.ReactNode }) {
  if (!screeningBackgroundEnabled()) notFound();
  return children;
}
