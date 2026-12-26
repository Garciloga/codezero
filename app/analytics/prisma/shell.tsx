import Link from 'next/link';
import styles from '../../components/orbit-surface.module.css';
import LocalizedContent from '../../components/localization/server';
import type {ReactNode} from 'react';

type Org = {id: string; name: string; team: boolean; admin: boolean};
/** Orbit X shell shared by the three Prisma analytics levels. */
export default function PrismaAnalyticsShell({title, subtitle, orgs, org, level, children}: {title: string; subtitle: string; orgs: Org[]; org: string | null; level: 'individual' | 'team' | 'organization'; children: ReactNode}) {
  const current = orgs.find(o => o.id === org);
  const q = org ? '?empresa=' + org : '';
  return <LocalizedContent><main className={'wrap ' + styles.surface} style={{paddingBlock: 24}}>
    <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA · ORBIT X · PRISMA ANALYTICS</p><h1>{title}</h1><p className={styles.muted}>{subtitle}</p></header>
    <nav className={styles.tabs} aria-label="Niveles de analítica">
      <Link prefetch={false} className={styles.button} href={'/analytics/prisma' + q} aria-current={level === 'individual' ? 'page' : undefined}>Mi evolución</Link>
      {current?.team && <Link prefetch={false} className={styles.button} href={'/analytics/prisma/equipo' + q} aria-current={level === 'team' ? 'page' : undefined}>Mi equipo</Link>}
      {current?.admin && <Link prefetch={false} className={styles.button} href={'/analytics/prisma/empresa' + q} aria-current={level === 'organization' ? 'page' : undefined}>Empresa</Link>}
    </nav>
    <form className={styles.filters} action={level === 'team' ? '/analytics/prisma/equipo' : level === 'organization' ? '/analytics/prisma/empresa' : '/analytics/prisma'} method="get" aria-label="Elegir organización">
      <label>Contexto<select name="empresa" defaultValue={org ?? ''}>{level === 'individual' && <option value="">Personal</option>}{orgs.filter(o => level === 'individual' || (level === 'team' ? o.team : o.admin)).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      <button className={styles.button} type="submit">Cambiar</button>
    </form>
    {children}
  </main></LocalizedContent>;
}
