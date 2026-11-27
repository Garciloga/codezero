import Link from 'next/link';
import {redirect} from 'next/navigation';
import {translatedMetadata} from '../../lib/localization/metadata';
import {localeContext} from '../../lib/localization/server';
import {workspaceUser} from '../../lib/workspace-server';
import {RESOURCE_CENTER_COPY as COPY} from '../../lib/localization/resource-center';
import {COLLABORATION_RULES, RESOURCE_GROUPS, searchResources} from '../../lib/expansion/resource-catalog.mjs';
import styles from './resources.module.css';
import { Button } from "../ui";

export async function generateMetadata() {
  return translatedMetadata({title:'Centro de recursos profesionales',robots:{index:false,follow:false}});
}

type Language = 'es'|'en'|'pt'|'fr';


export default async function ResourcesPage({searchParams}:{searchParams:Promise<{q?:string;group?:string}>}) {
  const session=await workspaceUser();
  if(!session) redirect('/login');
  const params=await searchParams;
  const {locale}=await localeContext();
  const language:Language=locale in COPY ? locale as Language : 'es';
  const c=COPY[language];
  const q=typeof params.q==='string'?params.q.trim().slice(0,120):'';
  const group=typeof params.group==='string'&&RESOURCE_GROUPS.includes(params.group as typeof RESOURCE_GROUPS[number])?params.group:'all';
  const items=searchResources({q,group,locale:language});
  return <main className={`wrap workplace-route ${styles.page}`}>
    <header className={styles.header}><span className="pill">GARCILOGA · BLOQUE 5</span><h1>{c.title}</h1><p>{c.intro}</p></header>
    <section className={`card ${styles.filtersPanel}`}>
      <form method="get" action="/resources" className={styles.filters}>
        <label htmlFor="resources-query" className={styles.query}>{c.query}
          <input id="resources-query" type="search" name="q" maxLength={120} defaultValue={q}/>
        </label>
        <label htmlFor="resources-group" className={styles.group}>{c.group}
          <select id="resources-group" name="group" defaultValue={group}>
            {RESOURCE_GROUPS.map(g=><option value={g} key={g}>{c.categories[g]}</option>)}
          </select>
        </label>
        <Button type="submit">{c.find}</Button>
        {(q||group!=='all')&&<Link href="/resources" className="btn secondary">{c.clear}</Link>}
      </form>
      <p className="muted" role="status">{items.length} {c.results}</p>
    </section>
    {items.length===0?<section className="card"><p>{c.empty}</p></section>:
      <section className={styles.results} aria-label={c.results}>
        {items.map(item=><article className={`card ${styles.item}`} key={item.id}>
          <div className={styles.badges}>
            <span className="pill">{c.categories[item.group]}</span><span className="pill">{c.access[item.access]}</span>
          </div>
          <h2>{item.title}</h2>
          <p className={styles.summary}>{item.summary}</p>
          {(item.id==='community'||item.id==='mentoring')&&<p className="muted">{COLLABORATION_RULES[item.id][language]}</p>}
          <Link className="btn secondary" prefetch={false} href={item.href} aria-label={c.open+': '+item.title}>{c.open}</Link>
        </article>)}
      </section>}
    <p className="muted">{c.note}</p>
  </main>;
}
