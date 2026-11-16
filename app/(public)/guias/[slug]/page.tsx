import {notFound} from 'next/navigation';
import {translatedMetadata} from '../../../../lib/localization/metadata';
import LocalizedContent from '../../../components/localization/server';
import PublicLink from '../../../components/public-link';
import '../../../design-system/tokens.css';
import '../../../design-system/public-components.css';
import {publicMetadata} from '../../../../lib/public-metadata';
import {usageGuide,usageGuides} from '../../../../lib/public-usage-guides';

type Props={params:Promise<{slug:string}>};
export const dynamicParams=false;
export function generateStaticParams(){return usageGuides.map(g=>({slug:g.slug}));}
export async function generateMetadata({params}:Props){
 const g=usageGuide((await params).slug);
 return g?translatedMetadata(publicMetadata(g.title,g.summary,'/guias/'+g.slug)):{};
}

export default async function GuidePage({params}:Props){
 const g=usageGuide((await params).slug);
 if(!g)notFound();
 return <LocalizedContent><main className="wrap gds-page">
  <header className="gds-block gds-page-intro public-section gds-intro-row">
   <div><span className="pill">GUÍA DE USO</span><h1>{g.title}</h1></div>
   <PublicLink className="btn secondary" href="/guias">Todas las guías</PublicLink>
  </header>
  <article className="gds-block gds-prose card">
   <p>{g.summary}</p>
   {g.sections.map(s=><section key={s.heading}><h2>{s.heading}</h2>
    {s.steps&&<ol>{s.steps.map(x=><li key={x}>{x}</li>)}</ol>}
    {s.paragraphs?.map(x=><p key={x}>{x}</p>)}
   </section>)}
   <h2>Preguntas que responde esta guía</h2><ul>{g.questions.map(q=><li key={q}>{q}</li>)}</ul>
   <p className="muted">Palabras relacionadas: {g.keywords.join(', ')}.</p>
  </article>
 </main></LocalizedContent>;
}
