import type { NextConfig } from "next";
import { codeRuntimeConfiguration } from "./lib/code-runtime-policy";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
  { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "object-src 'none'",
      "form-action 'self'"
    ].join("; ")
  }
];

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "fontkit"],
  outputFileTracingIncludes: {
    "/api/admin/crm/comunicaciones/template": ["./assets/harkat-commercial/**/*"],
    "/api/v1/timecards/history/export": ["./assets/attendance-fonts/**/*"],
    "/api/cron/ops": ["./assets/attendance-fonts/**/*"],
    "/api/screening/report/[reportId]": ["./assets/attendance-fonts/NotoSans-Regular.ttf"],
    "/api/screening/metrics-export": ["./assets/attendance-fonts/NotoSans-Regular.ttf"],
  },
  // The installed TypeScript 5 compiler supports Next's programmatic checker.
  // Keep build-time checking enabled without depending on captured tsc stdout.
  experimental: { useTypeScriptCli: false, ...(process.env.GARCILOGA_BUILD_CPUS === '2' ? { cpus: 2 } : {}) },
  async headers() {
    const codeRuntime = codeRuntimeConfiguration(process.env);
    const privateHeaders = [
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
    ];

    const privateApiHeaders = [
      { key: "Cache-Control", value: "private, no-store, max-age=0" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
    ];

    return [
      { source: "/admin/:path*", headers: privateHeaders },
      { source: "/dashboard/:path*", headers: privateHeaders },
      { source: "/inicio/:path*", headers: privateHeaders },
      { source: "/analytics/:path*", headers: privateHeaders },
      { source: "/learn/:path*", headers: privateHeaders },
      { source: "/profile/:path*", headers: privateHeaders },
      { source: "/detroid/:path*", headers: privateHeaders },
      ...["practice", "modules", "teams", "diplomas", "role-training", "community", "mentoring", "tool-labs", "role-skills", "growth", "weekly-cases", "competencies", "positions", "internal", "bi", "notifications", "resources", "diferenciadores", "workshops"].map(path => ({ source: `/${path}/:path*`, headers: privateHeaders })),
      { source: "/checkout/:path*", headers: privateHeaders },
      { source: "/tutor/:path*", headers: privateHeaders },
      { source: "/certificate/:path*", headers: privateHeaders },
      { source: "/verify/:path*", headers: privateHeaders },
      { source: "/login", headers: privateHeaders },
      { source: "/reset-password", headers: privateHeaders },
      { source: "/api/:path*", headers: privateApiHeaders },
      { source: "/talent/:path*", headers: privateHeaders },
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      { source: "/inventario", headers: [
        ...privateHeaders,
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
      ] },
      // Preserve the static experience security policies outside Vercel.
      {"source":"/recorrido/:path*","headers":[{"key":"Content-Security-Policy","value":"default-src 'self'; connect-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; object-src 'none'; base-uri 'none'"},{"key":"X-Content-Type-Options","value":"nosniff"},{"key":"Referrer-Policy","value":"no-referrer"},{"key":"X-Robots-Tag","value":"noindex, nofollow"}]},
      {"source":"/experience-center/:path*","headers":[{"key":"Content-Security-Policy","value":"default-src 'self'; connect-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; form-action 'none'; object-src 'none'; base-uri 'none'"},{"key":"X-Content-Type-Options","value":"nosniff"},{"key":"Referrer-Policy","value":"no-referrer"},{"key":"X-Robots-Tag","value":"noindex, nofollow"}]},
      // Talent uses same-origin POST forms followed by a 303 to the hosted Stripe UI.
      // Override only these billing paths; keep the global form-action restricted to self.
      ...["/talent/planes", "/api/talent/billing/checkout"].map(source => ({ source, headers: [{
        key: "Content-Security-Policy",
        value: securityHeaders.find(header => header.key === "Content-Security-Policy")!.value.replace(
          "form-action 'self'", "form-action 'self' https://checkout.stripe.com https://billing.stripe.com"
        ),
      }] })),
      // Lote 7.1 · the service worker must always revalidate and may only load same-origin code (after the global rule so its CSP wins).
      { source: "/sw.js", headers: [
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
      ] },
      ...(codeRuntime ? ["/practice-preview", "/practice", "/role-training/mixed"].map(source => ({ source, headers: [{ key: "Content-Security-Policy",
        value: securityHeaders.find(header => header.key === "Content-Security-Policy")!.value + `; frame-src 'self' ${codeRuntime.runtimeOrigin}` }] })) : []),
    ];
  },
};

export default nextConfig;


