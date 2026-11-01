import {notFound, redirect} from 'next/navigation';
import {internalCenterEnabled} from '../../lib/internal-feature';
import {getServerUser} from '../../lib/supabase-server';
import {getInternalAccess} from '../../lib/internal-access';
import {localeContext} from '../../lib/localization/server';
import {internalCopy} from '../../lib/localization/internal';
import {visibleInternalOperations, type InternalModule} from '../../lib/internal-operations.mjs';

export default async function InternalHome() {
  if (!internalCenterEnabled()) notFound();
  const {data:{user}} = await getServerUser();
  if (!user) redirect('/login');
  const access = await getInternalAccess(user.id);
  if (!access.staff) redirect('/dashboard');

  const t = internalCopy((await localeContext()).locale);
  // This catalog affects navigation only; each destination also verifies server permissions.
  const {available, planned} = visibleInternalOperations(access.permissions, access.owner, process.env.GARCILOGA_COURSE_EDITOR==='1');
  const renderCard = (item: InternalModule) => (
    <article className="card" key={item.id}>
      <h3>{t[item.titleKey]}</h3>
      <p>{t[item.descriptionKey]}</p>
      {item.href
        ? <a className="btn secondary" href={item.href}>{t.open}</a>
        : <span className="pill">{t.soon}</span>}
    </article>
  );

  return <main className="wrap">
    <div className="nav">
      <div>
        <span className="pill">{t.internal}</span>
        <h1>{t.center}</h1>
        <p className="muted">{t.homeIntro}</p>
      </div>
      <a className="btn secondary" href="/dashboard">{t.myAccount}</a>
    </div>
    {access.owner && <section className="card"><h2>{t.commandCenter}</h2><p>{t.commandCenterDesc}</p><a className="btn" href="/internal/command-center">{t.openCommandCenter}</a></section>}
    {access.owner && process.env.VERCEL_ENV==='preview' && process.env.CODEZERO_ENVIRONMENT==='sandbox' && <section className="card"><h2>Nara QA E2E</h2><p>Catálogo de módulos, descubrimiento de nuevas rutas y ejecución de pruebas QA desde un control.</p><a className="btn" href="/internal/nara-qa">Abrir laboratorio QA</a></section>}
    {available.length > 0 && <section aria-labelledby="operations-ready">
      <h2 id="operations-ready">{t.availableModules} ({available.length})</h2>
      <div className="grid grid3">{available.map(renderCard)}</div>
    </section>}
    {planned.length > 0 && <section aria-labelledby="operations-planned">
      <h2 id="operations-planned">{t.plannedModules} ({planned.length})</h2>
      <p className="muted">{t.plannedNote}</p>
      <div className="grid grid3">{planned.map(renderCard)}</div>
    </section>}
    {!available.length && !planned.length && <p role="status" className="card">{t.noModules}</p>}
    {access.owner && <p className="muted">{t.ownerNote}</p>}
  </main>;
}
