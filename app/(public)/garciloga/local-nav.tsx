"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type KeyboardEvent } from "react";
import styles from "./showcase.module.css";

const navigation = [
  { href: "/garciloga", label: "Visión general" },
  { href: "/garciloga/modulos", label: "Módulos" },
  { href: "/garciloga/demo", label: "Demo interactiva" },
  { href: "/garciloga/recorrido", label: "Recorrido" },
  { href: "/garciloga/planes", label: "Planes" },
  { href: "/garciloga/preguntas", label: "Preguntas" },
  { href: "/garciloga/contacto", label: "Contacto" }
] as const;

export default function LocalShowcaseNav() {
  const path = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);
  const active = (href: string) =>
    path === href || (href === "/garciloga/modulos" && path.startsWith("/garciloga/modulos/"));

  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [path]);

  function onMenuKeyDown(event: KeyboardEvent<HTMLDetailsElement>) {
    if (event.key === "Escape" && menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  }

  return <>
    <div className={styles.navItems}>
      {navigation.map(item => <Link key={item.href} prefetch={false} href={item.href}
        aria-current={active(item.href) ? "page" : undefined}>{item.label}</Link>)}
    </div>
    <details className={styles.mobileMenu} ref={menu} onKeyDown={onMenuKeyDown}>
      <summary>Explorar secciones <span aria-hidden="true">▾</span></summary>
      <div className={styles.mobileMenuLinks}>
        {navigation.map(item => <Link key={item.href} prefetch={false} href={item.href}
          aria-current={active(item.href) ? "page" : undefined}
          onClick={() => { if (menu.current) menu.current.open = false; }}>{item.label}</Link>)}
      </div>
    </details>
  </>;
}
