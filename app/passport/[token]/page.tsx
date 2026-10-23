import {notFound} from 'next/navigation';
import QRCode from 'qrcode';
import BrandLogo from '../../components/brand-logo';
import LocalizedContent from '../../components/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {createAdminSupabase} from '../../../lib/admin';
import {workspaceEnabled} from '../../../lib/workspace-sandbox';
import {talentCoreEnabled} from '../../../lib/talent-core';
import {PASSPORT_STATUS,tokenHash,validToken} from '../../../lib/passport-connect';
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Skill Passport verificable',robots:{index:false,follow:false}});}
type View={title:string;holder:string;organization:string;expires_at:string;created_at:string;credentials:{name:string;description:string;awarded_at:string;expires_at:string;status:string}[];projects:{title:string;skills:string[];evaluated_at:string}[]};

/** RV-3 · EXP-ENT-09: vista pública del Skill Passport. Estado calculado en vivo; nada se muestra tras revocar o vencer. */
export default async function Passport({params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 if(!workspaceEnabled()||!talentCoreEnabled()||!validToken(token))notFound();
 const {data,error}=await createAdminSupabase().rpc('read_skill_passport',{p_hash:tokenHash(token)});
 if(error||!data)notFound();
 const v=data as View,url=new URL('/passport/'+token,process.env.NEXT_PUBLIC_APP_URL??'https://codezero-nine.vercel.app').toString();
 const qr=await QRCode.toString(url,{type:'svg',margin:1,width:160,errorCorrectionLevel:'M'});
 const day=(iso:string)=>iso.slice(0,10);
 return <LocalizedContent><main className="wrap"><section className="card" style={{maxWidth:760,margin:'40px auto'}}>
  <p className="document-brand"><BrandLogo label="Garciloga"/></p><span className="pill">Skill Passport verificable</span>
  <h1>{v.title}</h1><p><strong translate="no">{v.holder}</strong> · <span translate="no">{v.organization}</span></p>
  <p className="muted">Consultado en vivo el {day(new Date().toISOString())}. Enlace válido hasta {day(v.expires_at)}. La persona titular eligió qué compartir y puede revocar este enlace en cualquier momento. Son credenciales internas de la organización, no certificados de Garciloga ni constancias laborales.</p>
  {v.credentials.length>0&&<><h2>Credenciales internas</h2><ul>{v.credentials.map((c,i)=><li key={i}><strong>{c.name}</strong> · {PASSPORT_STATUS[c.status]??c.status}{c.status==='valid'?` · otorgada ${day(c.awarded_at)}, vence ${day(c.expires_at)}`:''}<p className="muted">{c.description}</p></li>)}</ul></>}
  {v.projects.length>0&&<><h2>Proyectos internos evaluados</h2><ul>{v.projects.map((p,i)=><li key={i}><strong>{p.title}</strong>{p.skills.length?` · ${p.skills.join(', ')}`:''} · evaluado {day(p.evaluated_at)} con resultado «Cumple lo esperado»</li>)}</ul></>}
  <div aria-label="Código QR de este pasaporte" style={{width:160,background:'#fff',padding:4}} dangerouslySetInnerHTML={{__html:qr}}/>
 </section></main></LocalizedContent>;
}
