import Link from "next/link";
import { st } from "../../lib/screening/i18n";
import { ROLE_LABEL, type Permission } from "../../lib/screening/model";
import type { ScreeningRole } from "../../lib/screening/server";
import s from "../desempeno/desempeno.module.css";

const LINKS: { href: string; label: string; perm: Permission }[] = [
  { href: "/screening", label: "Expedientes", perm: "case.read" },
  { href: "/screening/operaciones", label: "Centro de operaciones", perm: "case.read" },
  { href: "/screening/indicadores", label: "Indicadores", perm: "metrics.read" },
  { href: "/screening/facturacion", label: "Facturación y créditos", perm: "billing" },
  { href: "/screening/configuracion", label: "Configuración", perm: "config" },
];

export function ScreeningNav({ locale, roles, current, active }: { locale: string; roles: ScreeningRole[]; current: ScreeningRole | null; active: string }) {
  const t = (v: string) => st(locale, v);
  const q = (href: string, org?: string) => href + "?empresa=" + encodeURIComponent(org ?? current?.organizationId ?? "");
  return (
    <nav aria-label={t("Background Screening")} className={s.hubLinks}>
      {LINKS.filter(l => current?.permissions.includes(l.perm) || (l.perm === "case.read" && current)).map(l => (
        <Link key={l.href} href={q(l.href)} className={l.href === active ? s.optionActive : s.link} aria-current={l.href === active ? "page" : undefined}>{t(l.label)}</Link>
      ))}
      {current && <span className={s.tag}>{t(ROLE_LABEL[current.role] ?? "Administrador")}</span>}
      {roles.length > 1 && roles.map(r => r.organizationId !== current?.organizationId && (
        <Link key={r.organizationId} className={s.muted} href={q(active, r.organizationId)}>{r.name}</Link>
      ))}
    </nav>
  );
}
