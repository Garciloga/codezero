"use client";
import Link, { useLinkStatus } from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ComponentProps } from "react";

/*
 * Public marketing link.
 *
 * Viewport prefetch stays disabled (it rendered every visible link on the server, and WebKit
 * canceled authentication redirects when it prefetched protected routes). Instead, a public
 * route is prefetched only when the visitor shows intent: pointer over, keyboard focus or
 * touch start. That makes the click almost instant without speculative load.
 * Registration, checkout, private, session-aware and static-file routes are never prefetched.
 */
const PREFETCHABLE = new Set([
  "/", "/overview", "/soluciones", "/productos", "/garciloga-talent", "/posiciones", "/planes",
  "/pricing", "/contact", "/about", "/como-funciona", "/programas", "/ruta", "/companies",
  "/experiencia", "/roadmap", "/faq", "/news", "/help", "/descargas", "/terms", "/privacy",
  "/cookies", "/confianza", "/refunds", "/guias",
]);

export function canIntentPrefetch(href: string) {
  if (!href.startsWith("/") || href.startsWith("//") || href.includes("?")) return false;
  return PREFETCHABLE.has(href.split("#")[0] || "/");
}

function NavigationPending() {
  const { pending } = useLinkStatus();
  // One page-wide flag drives the slim progress bar defined in motion-quality.css.
  useEffect(() => {
    if (!pending) return;
    const root = document.documentElement;
    root.dataset.navPending = "true";
    return () => { delete root.dataset.navPending; };
  }, [pending]);
  return null;
}

type Props = Omit<ComponentProps<typeof Link>, "href" | "prefetch"> & { href: string };

export default function PublicLink({ href, children, onPointerEnter, onFocus, onTouchStart, ...rest }: Props) {
  const router = useRouter();
  const prefetch = () => { if (canIntentPrefetch(href)) router.prefetch(href); };
  return <Link {...rest} href={href} prefetch={false}
    onPointerEnter={event => { prefetch(); onPointerEnter?.(event); }}
    onFocus={event => { prefetch(); onFocus?.(event); }}
    onTouchStart={event => { prefetch(); onTouchStart?.(event); }}>
    {children}<NavigationPending/>
  </Link>;
}
