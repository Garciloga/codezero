import Link from 'next/link';
import {redirect} from 'next/navigation';
import {publicMetadata} from '../../../lib/public-metadata';
import {localeContext} from '../../../lib/localization/server';

export const dynamic='force-dynamic';
export const metadata=publicMetadata(
 'Garciloga Talent · Reclutamiento y soluciones por demanda',
 'Conoce las opciones independientes y empresariales de Garciloga Talent.',
 '/talent'
);

const COPY={
 es:{
  eyebrow:'GARCILOGA · TALENT',
  title:'El talento adecuado. El modelo que necesitas.',
  intro:'Accede a servicios de búsqueda de talento por demanda o conoce las soluciones empresariales de Garciloga Talent. Los servicios y las suscripciones se contratan por separado; explorar opciones no genera cargos.',
  direct:'Headhunting On Demand',
  directCopy:'Describe tu vacante, prepara tu solicitud y revisa la propuesta comercial sin contratar la plataforma completa.',
  directCta:'Explorar On Demand',
  plans:'Talent para empresas',
  plansCopy:'Compara los planes y condiciones de una suscripción independiente para procesos de reclutamiento recurrentes.',
  plansCta:'Consultar planes',
  operations:'Operaciones de Talent',
  operationsCopy:'Las empresas y los colaboradores autorizados pueden consultar los procesos que les corresponden. El acceso depende de permisos y de la habilitación del servicio.',
  operationsCta:'Entrar a operaciones',
  disabled:'El canal On Demand no está habilitado actualmente.',
  note:'Los precios, la activación de herramientas y cualquier contrato se confirman en su propio flujo. Una solicitud de contacto no constituye una orden aceptada ni inicia un cobro.'
 },
 en:{
  eyebrow:'GARCILOGA · TALENT',
  title:'The right talent. The model you need.',
  intro:'Explore on-demand recruiting or enterprise Talent services. Services and subscriptions are contracted separately; browsing does not create charges.',
  direct:'On-Demand Headhunting',
  directCopy:'Describe your vacancy and request a commercial proposal without subscribing to the full platform.',
  directCta:'Explore On Demand',
  plans:'Talent for companies',
  plansCopy:'Review plans and terms for independent recurring recruiting operations.',
  plansCta:'View plans',
  operations:'Talent operations',
  operationsCopy:'Authorized company members may review permitted recruiting workflows, subject to service and role checks.',
  operationsCta:'Open operations',
  disabled:'The On Demand channel is not currently enabled.',
  note:'Prices, service activation and contracts are confirmed in their own checkout or contracting flows. An inquiry does not itself create an order or charge.'
 }
} as const;

/** Service discovery only. Talent itself remains separately contracted and authorized. */
type Props={params:Promise<{path?:string[]}>;searchParams:Promise<{intent?:string|string[]}>};
/** Root discovery reuses the existing optional catch-all. Historical quote links still
 * enter employer-first authorization; other old links keep their original redirect. */
export default async function TalentHome({params,searchParams}:Props){
 const [{path=[]},query]=await Promise.all([params,searchParams]);
 if(path.length===0&&(query.intent==='vacancy'||query.intent==='quote'))redirect('/talent/empresa');
 if(path.length!==0)redirect('/garciloga-talent');
 const {locale}=await localeContext();
 const t=locale==='es'?COPY.es:COPY.en;
 const onDemand=process.env.TALENT_ON_DEMAND_ENABLED==='1';
 return <main className="wrap public-home suite-page" style={{paddingBlock:'clamp(24px,5vw,64px)'}}>
  <header className="editorial-hero">
   <span className="pill">{t.eyebrow}</span>
   <h1>{t.title}</h1>
   <p>{t.intro}</p>
  </header>
  <section className="grid grid2" aria-label="Garciloga Talent">
   <article className="card">
    <h2>{t.direct}</h2><p>{t.directCopy}</p>
    {onDemand?<Link prefetch={false} className="btn" href="/talent/on-demand">{t.directCta}</Link>
     :<p role="status">{t.disabled}</p>}
   </article>
   <article className="card">
    <h2>{t.plans}</h2><p>{t.plansCopy}</p>
    <Link prefetch={false} className="btn" href="/talent/planes">{t.plansCta}</Link>
   </article>
   <article className="card">
    <h2>{t.operations}</h2><p>{t.operationsCopy}</p>
    <Link prefetch={false} className="btn secondary" href="/talent/operaciones">{t.operationsCta}</Link>
   </article>
  </section>
  <p className="muted" style={{marginTop:24}}>{t.note}</p>
 </main>;
}
