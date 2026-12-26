const works=[
 {title:'Diagnóstico de adopción',period:'Mayo · capítulos 4–6',area:'Customer Support',context:'Se detecta una caída de uso y discrepancias entre tickets, datos agregados y entrevistas.',
  objective:'Separar cohortes, confirmar hechos y documentar una hipótesis verificable.',
  evidence:['Hipótesis de causa raíz','Priorización de usuarios afectados','Plan de entrevistas y verificación'],
  outcome:'Ejemplo de aprendizaje: pasar de resolver tickets aislados a diagnosticar el contexto del cliente.'},
 {title:'Plan de recuperación de cuenta',period:'Junio · capítulos 7–9',area:'Soporte estratégico',context:'Una promesa prematura causa problemas en operación y deteriora la confianza.',
  objective:'Reconocer límites, contener el incidente y reconstruir el compromiso con responsables claros.',
  evidence:['Línea de tiempo del incidente','Matriz de riesgos y responsables','Acuerdo de seguimiento y recuperación'],
  outcome:'Ejemplo de aprendizaje: asumir una consecuencia futura y corregir el curso de acción.'},
 {title:'Propuesta de adopción y renovación',period:'Agosto · capítulos 13–15',area:'Puente hacia Account Manager',context:'El cliente necesita justificar valor y organizar una renovación sin ocultar incertidumbre.',
  objective:'Definir objetivos observables, criterios de adopción y un plan de relación entre equipos.',
  evidence:['Mapa de stakeholders','Criterios de éxito del piloto','Propuesta de revisión de valor'],
  outcome:'Señal hipotética de habilidades transferibles hacia gestión de cuentas.'},
 {title:'Caso puente de Account Management',period:'Octubre · capítulo 19',area:'Exploración profesional',context:'Un proyecto requiere coordinación comercial, operativa y de soporte con trade-offs explícitos.',
  objective:'Contrastar intereses y proponer una secuencia de decisiones que reduzca riesgos.',
  evidence:['Mapa de intereses de cliente','Secuencia de decisiones condicionadas','Propuesta de próximos hitos'],
  outcome:'Exploración sugerida, pendiente de evaluación humana y nuevos casos independientes.'}
] as const;
const previews=[
 {name:'Fundamentos de Customer Support',stage:'Vista de maqueta',state:'Sin emisión',detail:'Cómo se mostraría una constancia tras verificar evidencias y criterios.'},
 {name:'Decisiones y consecuencias',stage:'Vista de maqueta',state:'Sin emisión',detail:'Cómo se presentaría el historial de decisiones y su trazabilidad.'},
 {name:'Transición CS → AM',stage:'Ruta por acreditar',state:'No obtenida',detail:'Necesita casos puente, entregables evaluados y decisión formativa.'},
 {name:'Certificación PRISMA',stage:'Programa incompleto',state:'Pendiente',detail:'El 79.2% simulado no cumple la finalización académica.'}
] as const;
const base={background:'linear-gradient(160deg,rgba(25,67,61,.52),rgba(13,30,36,.92))',border:'1px solid rgba(136,217,187,.21)',borderRadius:17,padding:16} as const;
export function ShowcasePortfolio(){
 return <section style={{marginBottom:16,color:'#e7fff5'}}>
  <div style={{...base,marginBottom:12}}>
   <h2 style={{fontSize:22,margin:'0 0 5px'}}>Portafolio de trabajos · Cuenta simulada</h2>
   <p style={{margin:0,color:'#b3d3c7',fontSize:13}}>Cuatro ejemplos de entregables para estudiar la presentación del expediente. No son archivos enviados por una persona ni evaluaciones aprobadas.</p>
  </div>
  <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(285px,1fr))',gap:12}}>
   {works.map((work,i)=><article key={work.title} style={base}>
    <div style={{display:'flex',gap:7,flexWrap:'wrap',alignItems:'center'}}>
     <span style={{fontSize:11,fontWeight:800,color:'#9cebc8'}}>TRABAJO {i+1} / 4</span>
     <span style={{fontSize:11,color:'#e3c78f',border:'1px solid #897341',borderRadius:999,padding:'3px 8px'}}>SIMULADO · NO EVALUADO</span>
    </div>
    <h3 style={{fontSize:18,margin:'12px 0 6px'}}>{work.title}</h3>
    <p style={{fontSize:12,color:'#a7c9c0',margin:'0 0 12px'}}>{work.period} · {work.area}</p>
    <p style={{fontSize:13,color:'#d6eae4',lineHeight:1.5}}>{work.context}</p>
    <p style={{fontSize:13,color:'#e6fff6'}}><strong>Objetivo: </strong>{work.objective}</p>
    <details style={{background:'rgba(8,24,30,.6)',padding:'10px 12px',borderRadius:10,fontSize:12}}>
     <summary style={{cursor:'pointer',fontWeight:700,color:'#a5f0cf'}}>Ver estructura del entregable</summary>
     <ul style={{margin:'9px 0 0',paddingLeft:18,lineHeight:1.8}}>
      {work.evidence.map(point=><li key={point}>{point}</li>)}
     </ul>
     <p style={{color:'#c4d8d0',lineHeight:1.5}}>{work.outcome}</p>
    </details>
    <div style={{borderTop:'1px solid rgba(150,214,190,.2)',marginTop:12,paddingTop:10,fontSize:12,color:'#cbded8'}}>
     Validación académica: <strong>no realizada</strong>
    </div>
   </article>)}
  </div>
  <div style={{...base,marginTop:12}}>
   <h2 style={{fontSize:20,margin:'0 0 4px'}}>Tarjetas de certificaciones · Vista de maqueta</h2>
   <p style={{fontSize:12,color:'#b9d3c9',margin:'0 0 12px'}}>No se generan folios, firmas, insignias verificables ni diplomas. Las tarjetas muestran cómo se distinguiría una acreditación real de un avance incompleto.</p>
   <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:10}}>
    {previews.map(c=><div key={c.name} style={{padding:14,borderRadius:12,border:'1px solid rgba(134,216,187,.24)',background:'rgba(5,26,30,.7)'}}>
     <div style={{fontSize:11,color:'#9cebc8',fontWeight:800}}>GARCILOGA · VISTA PREVIA</div>
     <div style={{fontSize:15,fontWeight:800,margin:'7px 0'}}>{c.name}</div>
     <span style={{fontSize:12,color:'#efcf9a'}}>{c.state}</span>
     <div style={{fontSize:11,color:'#a7cbc0',marginTop:6}}>{c.stage}</div>
     <p style={{fontSize:12,color:'#c4d7ce',lineHeight:1.5,marginBottom:0}}>{c.detail}</p>
    </div>)}
   </div>
  </div>
 </section>;
}
