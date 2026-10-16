"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./showcase.module.css";

const navigation = [
  { href: "/garciloga", label: "Visión general" },
  { href: "/garciloga/modulos", label: "Módulos" },
  { href: "/garciloga/demo", label: "Demo interactiva" },
  { href: "/garciloga/recorrido", label: "Recorrido" },
  { href: "/garciloga/planes", label: "Planes" },
  { href: "/garciloga/contacto", label: "Contacto" }
];

export default function LocalShowcaseNav() {
  const path = usePathname();
  return <div className={styles.navItems}>{navigation.map(item =>
    <Link key={item.href} prefetch={false} href={item.href}
      aria-current={path === item.href || (item.href === "/garciloga/modulos" && path.startsWith("/garciloga/modulos/")) ? "page" : undefined}>
      {item.label}
    </Link>
  )}</div>;
}
