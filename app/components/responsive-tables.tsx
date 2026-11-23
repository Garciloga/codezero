'use client';
import {useEffect} from 'react';

/**
 * Presentation only: copies each column header into its cells as `data-label` so CSS can
 * stack table rows as cards on phones. Never changes data, order or behaviour.
 * Wide tables (> 6 columns) and tables inside .vivo-table-scroll keep horizontal scroll.
 */
function label(table: HTMLTableElement) {
  if (table.closest('.vivo-table-scroll') || table.dataset.cards === 'off') return;
  const heads = table.tHead?.rows[0]?.cells;
  if (!heads || heads.length < 2 || heads.length > 6) return;
  const names = Array.from(heads, cell => (cell.textContent ?? '').trim());
  for (const body of Array.from(table.tBodies)) {
    for (const row of Array.from(body.rows)) {
      Array.from(row.cells).forEach((cell, index) => {
        const name = names[index];
        if (name && cell.dataset.label !== name) cell.dataset.label = name;
      });
    }
  }
  if (table.dataset.cards !== 'on') table.dataset.cards = 'on';
}

export default function ResponsiveTables() {
  useEffect(() => {
    const root = document.getElementById('main-content') ?? document.body;
    let frame = 0;
    const scan = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => root.querySelectorAll('table').forEach(label));
    };
    scan();
    const observer = new MutationObserver(scan);
    observer.observe(root, {childList: true, subtree: true});
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, []);
  return null;
}
