import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "https://codezero-nine.vercel.app";
  return {
    rules: {
      userAgent: "*",
      allow: ["/", "/programas", "/companies", "/roadmap", "/help", "/about", "/pricing", "/faq", "/terms", "/privacy", "/refunds", "/contact"],
      disallow: ["/analytics", "/admin", "/api/", "/checkout", "/dashboard", "/inicio", "/learn/", "/profile", "/tutor", "/certificate", "/login", "/reset-password", "/help/tickets", "/help/suggestions"],
    },
    sitemap: `${base}/sitemap.xml`,
  };
}

