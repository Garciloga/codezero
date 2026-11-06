'use client';
import {useState} from 'react';
import Link from 'next/link';

type Interest='enterprise'|'workforce'|'time_off'|'development'|'prisma'|'talent'|'general';
const OPTIONS:ReadonlyArray<{id:Interest;title:string;message:string;href:string;link:string}>= [
 {id:'enterprise',title:'Quiero organizar toda mi empresa',message:'Garciloga ofrece una suite empresarial modular. Puedes revisar los planes y consultar qué módulos se encuentran activos para tu organización antes de contratar.',href:'/planes',link:'Consultar planes'},
 {id:'workforce',title:'Control de asistencia y tiempo',message:'Explora las herramientas de control de tiempo. La disponibilidad de Clock In y Time Tracking depende de los módulos habilitados y del plan vigente; no asumimos activación universal.',href:'/roadmap',link:'Ver estado de módulos'},
 {id:'time_off',title:'Vacaciones y ausencias',message:'Garciloga contempla Time Off y solicitudes de ausencia. Antes de contratar, confirma que el módulo esté operativo y disponible para tu empresa.',href:'/roadmap',link:'Consultar disponibilidad'},
 {id:'development',title:'Formar y desarrollar equipos',message:'Relaciona formación por puesto, evidencias, competencias y seguimiento de equipos. Las vistas y reportes se ajustan al rol y a los permisos de la empresa.',href:'/companies',link:'Soluciones para empresas'},
 {id:'prisma',title:'Conocer PRISMA',message:'PRISMA permite practicar decisiones y analizar consecuencias simuladas. Es una experiencia formativa: no predice resultados laborales reales.',href:'/experiencia',link:'Explorar experiencia'},
 {id:'talent',title:'Conocer Garciloga Talent',message:'Garciloga Talent reúne opciones de talento y selección según el producto contratado. Las funciones concretas se muestran de acuerdo con el acceso autorizado.',href:'/garciloga-talent',link:'Ver Garciloga Talent'},
 {id:'general',title:'No sé qué módulo necesito',message:'Puedes revisar una descripción de las soluciones o enviar una consulta. No es necesario contratar para solicitar información.',href:'/soluciones',link:'Explorar soluciones'},
];

export default function CommercialGuide({source}:{source:string}){
 const [interest,setInterest]=useState<Interest>('enterprise');
 const current=OPTIONS.find(x=>x.id===interest)!;
 const query=new URLSearchParams({product:current.id});
 if(source)query.set('source',source);
 return <section className="card organic-guide" aria-labelledby="organic-guide-title">
  <span className="pill">Orientación automática · Sin costo</span>
  <h2 id="organic-guide-title">Encuentra lo que necesita tu empresa</h2>
  <p className="muted">Esta guía responde con información general y rutas de Garciloga. No es un chat con inteligencia artificial ni confirma disponibilidad de módulos, precios o una reserva.</p>
  <div className="organic-guide-options" role="group" aria-label="Qué necesitas resolver">
   {OPTIONS.map(option=><button type="button" key={option.id} onClick={()=>setInterest(option.id)}
    aria-pressed={interest===option.id} className={interest===option.id?'organic-guide-option selected':'organic-guide-option'}>
    {option.title}
   </button>)}
  </div>
  <div className="organic-guide-answer" role="status" aria-live="polite">
   <h3>{current.title}</h3><p>{current.message}</p>
   <div className="organic-guide-actions">
    <Link className="btn secondary" prefetch={false} href={current.href}>{current.link}</Link>
    <Link className="btn secondary" prefetch={false} href={'/contact?'+query.toString()+'&request=information#demo'}>Solicitar información</Link>
    <Link className="btn accent" prefetch={false} href={'/contact?'+query.toString()+'&request=demo#demo'}>Solicitar demostración</Link>
   </div>
  </div>
 </section>;
}
