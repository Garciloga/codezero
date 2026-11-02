import Link from 'next/link';
import {redirect} from 'next/navigation';
import {accountNavigation} from '../../lib/organization-server';
import LocalizedContent from '../components/localization/server';
import {IntroGuideFinish} from '../components/intro-guides';
export const metadata={title:'Mis primeros pasos · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default async function FirstTenMinutes(){
 const account=await accountNavigation();
 if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const org=account.organization,orgId=org?.organization_id;
 const leader=Boolean(orgId&&['owner','admin','manager','supervisor'].includes(org?.role??''));
 const steps=leader?[
  {minute:'Minutos 1–3',title:'Reconoce tu equipo',detail:'Consulta la estructura y las asignaciones visibles para tu rol.',href:`/teams/${orgId}`,button:'Ver mi equipo'},
  {minute:'Minutos 4–7',title:'Identifica prioridades',detail:'Revisa acciones sugeridas a partir de indicadores autorizados, sin decisiones laborales automáticas.',href:`/teams/${orgId}/insights`,button:'Ver sugerencias'},
  {minute:'Minutos 8–10',title:'Consulta evidencia mensual',detail:'Compara seguimiento y práctica revisada con su procedencia.',href:`/teams/${orgId}/monthly`,button:'Abrir reporte'},
 ]:[
  {minute:'Minutos 1–3',title:'Explora tus puestos',detail:'Conoce los programas disponibles y elige una ruta de desarrollo.',href:'/programas',button:'Explorar programas'},
  {minute:'Minutos 4–7',title:'Descubre tu punto de partida',detail:'Consulta lo que tu evidencia real permite afirmar; sin registros suficientes no se inventan niveles.',href:'/mi-diagnostico',button:'Mi diagnóstico con evidencia'},
  {minute:'Minutos 8–10',title:'Conoce tu pasaporte',detail:'Revisa tu propio historial y decide si deseas compartir algo mediante el portafolio.',href:'/pasaporte',button:'Abrir pasaporte'},
 ];
 return <LocalizedContent><main className="wrap editorial-page" style={{paddingBlock:'2rem'}}>
  <header className="editorial-hero"><span className="pill">Tu primer recorrido</span><h1>Diez minutos para encontrar valor</h1>
   <p className="editorial-lead">Esta guía usa tu contexto de cuenta y organización para sugerir un recorrido sin cambiar permisos ni progreso académico. Al finalizar, puedes ocultar el acceso rápido en este navegador.</p></header>
  <section aria-labelledby="ten-minute-steps" className="editorial-section">
   <h2 id="ten-minute-steps">Tres pasos para empezar</h2><div className="grid grid3">
   {steps.map(step=><article className="card" key={step.minute}>
    <span className="pill">{step.minute}</span><h3>{step.title}</h3><p>{step.detail}</p>
    <Link href={step.href} className="btn secondary">{step.button}</Link>
   </article>)}</div>
  </section><p className="muted">Las duraciones son sugeridas, no tiempos de uso medidos. No garantizan resultados ni habilitan funciones fuera de tu plan.</p>
  <IntroGuideFinish userId={account.user.id} guide="recorrido"/>
  <Link href="/inicio" className="btn secondary">Volver a mi inicio</Link>
 </main></LocalizedContent>;
}
