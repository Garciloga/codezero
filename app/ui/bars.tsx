'use client';
/*
 * Bars · rediseño fase 1. Frosted glass only where content scrolls underneath (top bars, bottom tabs,
 * fixed actions, selection bar); solid fallbacks when blur is unsupported or the person reduced transparency.
 */
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';

/** True once the page has scrolled past `offset`: the glass gets denser and casts a soft shadow. */
export function useScrolled(offset = 8) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    let frame = 0;
    const update = () => { if (frame) return; frame = window.requestAnimationFrame(() => { setScrolled(window.scrollY > offset); frame = 0; }); };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => { window.removeEventListener('scroll', update); window.cancelAnimationFrame(frame); };
  }, [offset]);
  return scrolled;
}

export function GlassBar({ title, children, tone = 'light', sticky = true, className, as = 'header' }: {
  title?: ReactNode; children?: ReactNode; tone?: 'light' | 'dark'; sticky?: boolean; className?: string; as?: 'header' | 'div';
}) {
  const scrolled = useScrolled();
  const Tag = as;
  return <Tag className={['gui-bar', 'gui-glass', tone === 'dark' && 'gui-glass--dark', sticky && 'gui-bar--sticky', className].filter(Boolean).join(' ')} data-scrolled={scrolled ? 'true' : undefined}>
    {title && <h1 className="gui-bar-title">{title}</h1>}{children}
  </Tag>;
}

/** Primary action of a form on phones: fixed at the bottom, full width, hidden while the keyboard is open. */
export function ActionBar({ children, fixed = true, className }: { children: ReactNode; fixed?: boolean; className?: string }) {
  return <div className={['gui-action-bar', 'gui-glass', 'gui-glass--top-line', fixed && 'gui-action-bar--fixed', className].filter(Boolean).join(' ')}>{children}</div>;
}

/** Floating dark glass bar for bulk actions on selected table rows. */
export function SelectionBar({ count, label, children, inline, className }: { count: number; label: (count: number) => ReactNode; children: ReactNode; inline?: boolean; className?: string }) {
  if (count < 1) return null;
  return <div role="region" aria-live="polite" className={['gui-selection-bar', 'gui-glass', 'gui-glass--dark', inline && 'gui-selection-bar--inline', className].filter(Boolean).join(' ')}>
    <span>{label(count)}</span>{children}
  </div>;
}

export type TabItem = { href: string; label: string; icon: ReactNode; badge?: number; current?: boolean };
/** Bottom tab bar for phones: 4–5 entries by role, the rest under «Más». */
export function TabBar({ items, label, className }: { items: TabItem[]; label: string; className?: string }) {
  return <nav aria-label={label} className={['gui-tabbar', 'gui-glass', 'gui-glass--top-line', className].filter(Boolean).join(' ')}>
    {items.map(item => <Link key={item.href} href={item.href} prefetch={false} className="gui-tab" aria-current={item.current ? 'page' : undefined}>
      <span className="gui-tab-icon" aria-hidden="true">{item.icon}</span>{item.label}
      {item.badge ? <span className="gui-badge">{item.badge > 99 ? '99+' : item.badge}</span> : null}
    </Link>)}
  </nav>;
}
