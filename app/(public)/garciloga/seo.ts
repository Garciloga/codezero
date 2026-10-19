import type { Metadata } from "next";

/**
 * All marketing showcase routes stay hidden from search engines until an
 * explicitly authorized commercial publication. The demo is always noindex.
 * No shared Next.js configuration or global robots policy is changed.
 */
export function publicShowcaseRobots(): Metadata["robots"] {
  return process.env.GARCILOGA_PUBLIC_EXPERIENCE_INDEX === "1"
    ? { index: true, follow: true }
    : { index: false, follow: false, nocache: true };
}
