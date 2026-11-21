"use client";
import Link from "next/link";
import type { Layout } from "../../lib/plan-layout-composer";
import { breadcrumbsFor } from "../../lib/plan-layout-composer";

const LABELS = {
  "es-MX": { modules: "Tus módulos", crumbs: "Ruta de navegación" },
  en: { modules: "Your modules", crumbs: "Breadcrumb" },
  pt: { modules: "Seus módulos", crumbs: "Trilha de navegação" },
  fr: { modules: "Vos modules", crumbs: "Fil d’Ariane" },
} as const;

/**
 * GARCILOGA_ADAPTIVE_NAV only. On /inicio: the plan-ordered shortcuts of the composed layout
 * (same source as the menu, so it adapts to owner/admin/manager/employee/personal alike).
 * Elsewhere: breadcrumbs derived from the same layout. Never adds a destination.
 */
export default function AdaptiveContextBar({ layout, path }: { layout: Layout; path: string }) {
  const t = LABELS[layout.locale] ?? LABELS["es-MX"];
  if (layout.state === "loading") return null;
  if (path === "/inicio" || path === "/dashboard") {
    if (!layout.quickActions.length && !layout.notice) return null;
    return (
      <nav className="adaptive-context-bar" aria-label={t.modules}>
        {layout.notice && <p role="status">{layout.notice}</p>}
        {layout.quickActions.length > 0 && <>
          <strong>{t.modules}</strong>
          <ul>{layout.quickActions.map(a => <li key={a.href}><Link prefetch={false} href={a.href}>{a.label}</Link></li>)}</ul>
        </>}
      </nav>
    );
  }
  const exact = breadcrumbsFor(layout, path);
  const crumbs = exact.length ? exact : (() => {
    const hit = layout.sidebar.flatMap(s => s.items.map(i => ({ s, i }))).find(({ i }) => i.href.split(/[?#]/)[0] === path);
    return hit ? breadcrumbsFor(layout, hit.i.href) : [];
  })();
  if (!crumbs.length) return null;
  return (
    <nav className="adaptive-context-bar" aria-label={t.crumbs}>
      <ol>{crumbs.map((c, i) => <li key={i}>{c.href ? <Link prefetch={false} href={c.href}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>)}</ol>
    </nav>
  );
}
