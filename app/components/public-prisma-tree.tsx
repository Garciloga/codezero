import {serverTranslator} from '../../lib/localization/server';
import {PUBLIC_EXPANDED_SCENARIO,PUBLIC_EXPANDED_LAYOUT} from '../../lib/prisma-public-expanded';
import PublicDecisionExplorer from './public-decision-explorer';

const COPY={
 badge:'PRISMA · DEMOSTRACIÓN INTERACTIVA',title:'Cada decisión cambia lo que viene.',
 intro:'Prueba un caso ficticio. Explora caminos, observa consecuencias y descubre cómo una elección puede cambiar lo que ocurre después.',
 note:'Caso público de demostración · No guarda progreso ni concede certificados.',
 chosen:'Camino elegido',alternative:'Alternativa',delayed:'Efecto diferido',recovery:'Recuperación',
 fit:'Ajustar mapa',zoomIn:'Acercar',zoomOut:'Alejar',reset:'Probar mis decisiones',
 investigate:'Ver ruta: investigar',promise:'Ver ruta: prometer',recover:'Ver ruta: recuperar',
 canvas:'Mapa panorámico de decisiones del caso ficticio',hint:'Desplázate por el mapa o ajusta el zoom. Selecciona una situación para conocerla.',
 choices:'Toma una decisión',finished:'Recorrido terminado',current:'Situación actual',inspect:'Situación del ejemplo',
 locked:'Requiere más confianza en este caso',trust:'Confianza',capacity:'Capacidad',risk:'Riesgo',
 metrics:'Indicadores del caso simulado',summary:'Lo que cambió en este recorrido',
 future:'Una elección anterior activó su consecuencia en esta etapa.',
 waiting:'La consecuencia diferida todavía no se ha activado.',
 noEffects:'Esta elección no activó efectos diferidos.',
 history:'Decisiones de este recorrido',newAttempt:'Volver a empezar',
 countsNote:'Las cantidades corresponden únicamente a esta demostración.',
 situations:'situaciones',alternatives:'alternativas',endings:'cierres',
 personal:'Mi recorrido real en Prisma',cta:'Empezar mi desarrollo',
 conclusion:'Los cierres abren una reflexión sobre habilidades; no representan ascensos ni resultados laborales garantizados.',
 close:'Cerrar detalle',error:'No se pudo aplicar esta decisión. Vuelve a empezar.',
 competencies:'Competencias practicadas en la simulación',teamSignal:'Colaboración del equipo',businessSignal:'Impacto en el negocio',
 simulated:'Señales estimadas para un ejemplo ficticio; no miden personas ni empresas reales.',
 skills:'Competencias relacionadas',
 } as const;

export default async function PublicPrismaTree(){
 const t=await serverTranslator();
 const scenario={...PUBLIC_EXPANDED_SCENARIO,nodes:PUBLIC_EXPANDED_SCENARIO.nodes.map(n=>({...n,title:t(n.title),choices:n.choices.map(c=>({...c,label:t(c.label)}))}))};
 const layout=Object.fromEntries(Object.entries(PUBLIC_EXPANDED_LAYOUT).map(([id,n])=>[id,{...n,title:t(n.title),description:t(n.description)}]));
 const copy=Object.fromEntries(Object.entries(COPY).map(([k,v])=>[k,t(v)])) as {[K in keyof typeof COPY]:string};
 return <PublicDecisionExplorer scenario={scenario} layout={layout} copy={copy}/>;
}
