import Link from "next/link";

type Action = { href: string; label: string };

/** UX-09: one pattern for loading, empty and error states. Text is localized by the page wrapper. */
export default function StateMessage({ kind, title, detail, actions = [] }: { kind: "loading" | "empty" | "error"; title: string; detail?: string; actions?: Action[] }) {
  return <section className="ds-state" data-kind={kind} role={kind === "error" ? "alert" : "status"} aria-busy={kind === "loading" || undefined}>
    <h2>{title}</h2>
    {detail && <p>{detail}</p>}
    {kind === "loading" && <div className="ds-skeleton" aria-hidden="true"><span/><span/><span/></div>}
    {actions.length > 0 && <div className="ds-state-actions">{actions.map((a, i) => <Link prefetch={false} key={a.href} className={i === 0 ? "btn" : "btn secondary"} href={a.href}>{a.label}</Link>)}</div>}
  </section>;
}
