import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireOwner } from '../../../../lib/admin';
import { getServerUser } from '../../../../lib/supabase-server';
import { ANDROID_NEWS_DRAFT, type AndroidNewsLocale } from '../../../../lib/news-draft-android';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Novedades Android · Borrador privado · Garciloga',
  robots: { index: false, follow: false }
};
type Props = { searchParams: Promise<{ lang?: string }> };
const languages: { code: AndroidNewsLocale; label: string }[] = [
  { code: 'es', label: 'Español' }, { code: 'en', label: 'English' },
  { code: 'pt', label: 'Português' }, { code: 'fr', label: 'Français' }
];

export default async function AndroidNewsOwnerDraft({ searchParams }: Props) {
  const { data: { user } } = await getServerUser();
  if (!user) redirect('/login');
  try { await requireOwner(user.id); } catch { notFound(); }
  const params = await searchParams;
  const lang: AndroidNewsLocale = languages.some(x => x.code === params.lang)
    ? params.lang as AndroidNewsLocale : 'es';
  const item = ANDROID_NEWS_DRAFT;
  const copy = item.languages[lang];
  return <main className="wrap">
    <div className="nav">
      <div>
        <span className="pill">{copy.label}</span>
        <h1>Vista previa · Novedades Android</h1>
        <p>Solo el propietario puede acceder. Este anuncio no aparece en /news y no se ha publicado.</p>
      </div>
      <Link href="/news" className="btn secondary">Ver Novedades públicas</Link>
    </div>
    <nav className="card" aria-label="Idioma del borrador">
      <div className="public-actions">
        {languages.map(x => <Link key={x.code} className={'btn ' + (x.code === lang ? '' : 'secondary')}
          aria-current={x.code === lang ? 'page' : undefined}
          href={'/admin/marketing/news-drafts?lang=' + x.code}>{x.label}</Link>)}
      </div>
      <p className="muted">Traducciones preparadas como borrador; revisión lingüística humana pendiente.</p>
    </nav>
    <article className="card">
      <time dateTime={item.date}>{item.date}</time> · <span className="pill">{copy.category}</span>
      <h2>{copy.title}</h2>
      <p>{copy.lead}</p>
      <h3>{copy.featureTitle}</h3><p>{copy.featureText}</p>
      <h3>{copy.testingTitle}</h3><p>{copy.testingText}</p>
      <h3>{copy.limitsTitle}</h3><p>{copy.limitsText}</p>
      <div className="public-actions">
        {item.downloadUrl
          ? <a className="btn" href={item.downloadUrl} download>{copy.downloadPending}</a>
          : <span className="btn secondary" aria-disabled="true">{copy.downloadPending}</span>}
        <Link href="/programas" className="btn secondary">{copy.catalogueAction}</Link>
      </div>
      <p className="muted">{copy.downloadNote}</p>
      <p><strong>{copy.closing}</strong></p>
    </article>
    <section className="card">
      <h2>Control interno de publicación</h2>
      <p>Estado: BORRADOR. APK verificado: v{item.androidVersion} (debug, prueba privada).</p>
      <p>Código nativo de referencia: v{item.sourceVersion}; no hay APK v{item.sourceVersion} verificado.</p>
      <p>Archivo: {item.artifactName} · {item.artifactBytes} bytes.</p>
      <p>SHA-256: <code>{item.sha256}</code></p>
      <p>Antes de activar: archivo de descarga público y seguro; APK de distribución firmado; pruebas de inicio de sesión, cuentas, accesibilidad, permisos y políticas. Se necesita una nueva autorización del propietario.</p>
    </section>
  </main>;
}
