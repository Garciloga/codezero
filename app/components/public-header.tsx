"use client";
import LocalizedContent from "./localization/client";
import LanguageSelector from "./localization/language-selector";

import PublicLink from "./public-link";
import "../design-system/public-chrome.css";
import AnimatedBrand from "./animated-brand";
import PublicSuiteMenu from "./public-suite-menu";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

const links = [
  { label: "Inicio", href: "/" },
  { label: "Overview", href: "/overview" },
  { label: "Soluciones", href: "/soluciones" },
  { label: "Productos", href: "/productos" },
  { label: "Garciloga Talent", href: "/garciloga-talent" },
  { label: "Posiciones", href: "/posiciones" },
  { label: "Planes", href: "/planes" },
  { label: "Contacto", href: "/contact" },
];
export default function PublicHeader({ authenticated }: { authenticated: boolean }) {
  const pathname = usePathname();
  const mobileMenu = useRef<HTMLDetailsElement>(null);
  const closeMenu = () => { if (mobileMenu.current) mobileMenu.current.open = false; };
  useEffect(() => { if (mobileMenu.current) mobileMenu.current.open = false; }, [pathname]);
  const isMobileHome = pathname === "/";
  const [glass,setGlass] = useState(false);
  useEffect(() => {
    if (!isMobileHome) return;
    let frame = 0;
    const update = () => {
      if(frame) return;
      frame = window.requestAnimationFrame(() => {
        setGlass(window.scrollY > 42);
        frame = 0;
      });
    };
    update();
    window.addEventListener("scroll", update, {passive:true});
    return () => {
      window.removeEventListener("scroll", update);
      window.cancelAnimationFrame(frame);
    };
  }, [isMobileHome]);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if (mobileMenu.current?.open && !mobileMenu.current.contains(event.target as Node)) closeMenu();
    };
    document.addEventListener("pointerdown", closeOutside, { passive: true });
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);
  const navigation = <LocalizedContent><>{links.map(link => <PublicLink href={link.href} key={link.href}
    aria-current={pathname === link.href ? "page" : undefined}>{link.label}</PublicLink>)}</></LocalizedContent>;
  return <LocalizedContent><header className={"public-header"+(isMobileHome?" public-header--orbit-home":"")} data-home-scrolled={isMobileHome && glass ? "true" : undefined}>
    <div className="public-header-inner public-header-layout">
      <PublicLink className="public-brand g-brand-interactive" href="/" aria-label="Garciloga · Inicio"><AnimatedBrand key={pathname}/></PublicLink>
      <nav className="public-nav public-desktop-nav suite-public-desktop-nav" aria-label="Navegación pública"><PublicLink href="/" aria-current={pathname==="/"?"page":undefined}>Inicio</PublicLink><PublicSuiteMenu/><PublicLink href="/garciloga-talent" aria-current={pathname==="/garciloga-talent"?"page":undefined}>Garciloga Talent</PublicLink></nav>
      <div className="public-auth">{authenticated ? <PublicLink className="btn" href="/dashboard">Ir a mi panel</PublicLink> : <>
        <PublicLink href="/login">Entrar</PublicLink><PublicLink className="btn" href="/login?modo=registro">Empezar gratis</PublicLink>
      </>}</div>
      <details ref={mobileMenu} className="public-mobile-menu public-mobile-menu--premium" onKeyDown={event => {
        if (event.key === "Escape" && mobileMenu.current?.open) {
          closeMenu();
          mobileMenu.current.querySelector("summary")?.focus();
        }
      }}><summary><span className="public-menu-toggle-label">Explorar Garciloga</span><span className="public-menu-toggle-icon" aria-hidden="true"><span className="public-menu-toggle-line"/><span className="public-menu-toggle-line"/><span className="public-menu-toggle-line"/></span></summary>
        <nav className="public-nav" aria-label="Navegación pública móvil" onClick={event => {
          if ((event.target as HTMLElement).closest("a")) closeMenu();
        }}>{authenticated ? <PublicLink href="/dashboard">Ir a mi panel</PublicLink> : <><PublicLink href="/login">Entrar</PublicLink><PublicLink href="/login?modo=registro">Empezar gratis</PublicLink></>}{navigation}</nav>
      </details>
      <LanguageSelector />
    </div>
  </header></LocalizedContent>;
}


