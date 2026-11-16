import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  // Canonical public origin, independent of Preview environment variables.
  const base = "https://garciloga.com";
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/programas", "/companies", "/roadmap", "/help", "/about", "/pricing", "/faq", "/terms", "/privacy", "/refunds", "/contact", "/guias"],
      disallow: ["/analytics", "/admin", "/api/", "/checkout", "/dashboard", "/inicio", "/learn/", "/profile", "/tutor", "/certificate", "/login", "/reset-password", "/help/tickets", "/help/suggestions"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}

