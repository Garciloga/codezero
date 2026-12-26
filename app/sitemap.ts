import type { MetadataRoute } from "next";
import published from "../lib/position-curricula/published.json";
import {usageGuides} from "../lib/public-usage-guides";
import {publicDiagnosticEnabled} from "../lib/public-diagnostic";

export default function sitemap(): MetadataRoute.Sitemap {
  // Public Garciloga knowledge ingestion and canonical SEO share one verified domain.
  // Never publish stale preview/codezero hostnames in the public sitemap.
  const base = "https://garciloga.com";
  const paths = ["", "/buscar-trabajo", "/como-funciona", "/ruta", "/programas", "/companies", "/about", "/pricing", "/roadmap", "/faq", "/help", "/terms", "/privacy", "/refunds", "/contact", "/overview", "/soluciones", "/productos", "/productos/background-screening", "/garciloga-talent", "/posiciones", "/planes", "/descargas", "/guias"];
  if (publicDiagnosticEnabled()) paths.splice(2, 0, "/diagnostico");
  const guides = usageGuides.map((g) => `/guias/${g.slug}`);
  const programs = published.map((program) => `/programas/${program.key}`);
  const weekly = new Set(["", "/pricing", "/programas"]);
  const priority = (path: string) => path === "" ? 1 : path === "/pricing" || path === "/programas" ? 0.9 : path.startsWith("/programas/") ? 0.8 : path === "/companies" || path === "/diagnostico" ? 0.7 : 0.6;
  return [...paths, ...programs, ...guides].map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: weekly.has(path) ? "weekly" : "monthly",
    priority: priority(path),
  }));
}
