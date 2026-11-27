import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import type {Metadata} from 'next';
import {accountNavigation} from '../../lib/organization-server';
import {roleTrainingEnabled,trainingPerson} from '../../lib/role-training-server';
import {ROLE_WORKFLOWS} from '../../lib/career-role-workflows';
import {futureRadar,type FutureRadarRow} from '../../lib/future-radar';
import {localeContext,serverTranslator} from '../../lib/localization/server';
import {competencyProfile} from '../../lib/competency-matrix';
import LocalizedContent from '../components/localization/server';
import styles from './radar-profesional.module.css';
import { Button } from "../ui";

export const metadata:Metadata={title:'Radar de Futuro Profesional',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
type ComparisonSource='selected'|'goal'|'assigned'|'none';
const copy={
 es:{eyebrow:'GARCILOGA / TU FUTURO PROFESIONAL',title:'Radar de futuro profesional',lead:'Tu trayectoria, explicada con evidencias. Explora las competencias de una posición y descubre qué practicar después.',current:'Tu puesto actual',currentUnknown:'Sin puesto registrado',goal:'Tu objetivo profesional',goalUnknown:'Aún no definido',route:'Ruta formativa asignada',routeUnknown:'Sin ruta asignada',compare:'Referencia de aprendizaje',choose:'Explorar otro puesto',submit:'Comparar competencias',noRoles:'No hay perfiles formativos publicados para comparar.',goalSource:'Comparación con tu objetivo registrado',assignedSource:'Comparación con tu ruta formativa, no con un ascenso',selectedSource:'Exploración personal: no cambia tu puesto ni tu objetivo guardado',noneSource:'Elige un perfil para empezar',evidence:'Con evidencia suficiente',covered:'Al nivel del perfil',gaps:'Por fortalecer',pending:'Aún por evaluar',ready:'Competencias al nivel esperado',readyHint:'Evidencia suficiente y nivel igual o mayor al referente educativo.',gapsHint:'Competencias medidas que pueden fortalecerse mediante práctica y reevaluación.',pendingHint:'Sin suficientes evidencias revisadas. No representan una calificación baja.',emptyReady:'Aún no hay competencias verificadas al nivel de referencia.',emptyGaps:'No existen brechas comprobables para este perfil con los datos actuales.',emptyPending:'Todas las competencias del perfil tienen evidencia suficiente.',level:'Nivel observado',expected:'Meta formativa',proof:'Evidencias',notEnough:'Pendiente',importance:'Prioridad formativa',high:'Alta',medium:'Media',low:'Complementaria',back:'Volver a Inicio',practise:'Ir a mi ruta de aprendizaje',map:'Ver mapa de carrera',disclaimer:'Esta herramienta compara evidencias formativas con perfiles educativos. No mide desempeño laboral ni predice contrataciones, promociones, salarios o probabilidades de éxito.',coverage:'Cobertura de medición',coverageNote:'No es una puntuación de empleabilidad ni de preparación para un ascenso.',missing:'La fuente de evidencias no está disponible. No se estiman niveles.',noProfile:'Todavía no hay un perfil comparable. Selecciona un puesto publicado.',privacy:'Solo se utiliza tu información autorizada en la empresa o espacio personal seleccionado.'},
 en:{eyebrow:'GARCILOGA / YOUR PROFESSIONAL FUTURE',title:'Professional Future Radar',lead:'Your development explained with evidence. Explore the skills expected for a role and discover what to practice next.',current:'Your current job',currentUnknown:'No job recorded',goal:'Your career goal',goalUnknown:'Not defined yet',route:'Assigned learning route',routeUnknown:'No route assigned',compare:'Learning benchmark',choose:'Explore another role',submit:'Compare skills',noRoles:'No published learning profiles available.',goalSource:'Compared with your saved career goal',assignedSource:'Compared with your assigned learning route, not a promotion',selectedSource:'Personal exploration: this does not change your job or saved goal',noneSource:'Choose a role to begin',evidence:'With sufficient evidence',covered:'Meeting learning target',gaps:'To strengthen',pending:'Still to assess',ready:'Skills meeting the learning target',readyHint:'Sufficient evidence and an observed level at or above the learning reference.',gapsHint:'Measured skills that may benefit from more practice and reassessment.',pendingHint:'Not enough reviewed evidence. This does not indicate a low score.',emptyReady:'No skills have verified evidence meeting this reference yet.',emptyGaps:'No verifiable gaps against this profile with the current data.',emptyPending:'All profile skills have sufficient evidence.',level:'Observed level',expected:'Learning target',proof:'Evidence',notEnough:'Not yet assessed',importance:'Learning priority',high:'High',medium:'Medium',low:'Supplementary',back:'Back to Home',practise:'Open my learning route',map:'View career map',disclaimer:'This tool compares learning evidence with educational profiles. It does not assess job performance or predict hiring, promotions, salary or chances of success.',coverage:'Assessment coverage',coverageNote:'This is not an employability or promotion-readiness score.',missing:'Evidence is currently unavailable. No levels are estimated.',noProfile:'No comparable profile yet. Choose a published role.',privacy:'Only your authorized data for the selected company or personal workspace is used.'},
 pt:{eyebrow:'GARCILOGA / SEU FUTURO PROFISSIONAL',title:'Radar de futuro profissional',lead:'Seu desenvolvimento explicado com evidências. Explore as competências de um cargo e descubra o que praticar.',current:'Seu cargo atual',currentUnknown:'Cargo não registrado',goal:'Seu objetivo profissional',goalUnknown:'Ainda não definido',route:'Trilha de aprendizagem atribuída',routeUnknown:'Sem trilha atribuída',compare:'Referência de aprendizagem',choose:'Explorar outro cargo',submit:'Comparar competências',noRoles:'Não há perfis de aprendizagem publicados.',goalSource:'Comparação com seu objetivo registrado',assignedSource:'Comparação com a trilha atribuída, não com uma promoção',selectedSource:'Exploração pessoal: não altera seu cargo nem objetivo salvo',noneSource:'Escolha um cargo para começar',evidence:'Com evidências suficientes',covered:'No nível esperado',gaps:'Para fortalecer',pending:'Ainda por avaliar',ready:'Competências no nível esperado',readyHint:'Evidências suficientes e nível observado igual ou superior à referência.',gapsHint:'Competências medidas que podem melhorar com prática e reavaliação.',pendingHint:'Ainda sem evidências revisadas suficientes. Não representa uma nota baixa.',emptyReady:'Ainda não há competências comprovadas no nível da referência.',emptyGaps:'Não há lacunas verificáveis com os dados atuais.',emptyPending:'Todas as competências têm evidências suficientes.',level:'Nível observado',expected:'Meta formativa',proof:'Evidências',notEnough:'Pendente',importance:'Prioridade formativa',high:'Alta',medium:'Média',low:'Complementar',back:'Voltar ao Início',practise:'Abrir minha trilha',map:'Ver mapa de carreira',disclaimer:'Esta ferramenta compara evidências de aprendizagem com perfis educacionais. Não avalia desempenho profissional nem prevê contratações, promoções, salários ou chances de sucesso.',coverage:'Cobertura de avaliação',coverageNote:'Não é uma pontuação de empregabilidade nem de prontidão para promoção.',missing:'As evidências não estão disponíveis. Não estimamos níveis.',noProfile:'Ainda não há perfil para comparar. Escolha um cargo publicado.',privacy:'São usados apenas seus dados autorizados na empresa ou no espaço pessoal selecionado.'},
 fr:{eyebrow:'GARCILOGA / VOTRE AVENIR PROFESSIONNEL',title:'Radar de votre avenir professionnel',lead:'Votre évolution expliquée par des preuves. Explorez les compétences d’un poste et découvrez quoi pratiquer.',current:'Votre poste actuel',currentUnknown:'Aucun poste enregistré',goal:'Votre objectif professionnel',goalUnknown:'Pas encore défini',route:'Parcours de formation attribué',routeUnknown:'Aucun parcours attribué',compare:'Référence pédagogique',choose:'Explorer un autre poste',submit:'Comparer les compétences',noRoles:'Aucun profil de formation publié.',goalSource:'Comparaison avec votre objectif enregistré',assignedSource:'Comparaison avec votre parcours attribué, pas avec une promotion',selectedSource:'Exploration personnelle : ne modifie ni votre poste ni votre objectif enregistré',noneSource:'Choisissez un poste pour commencer',evidence:'Avec preuves suffisantes',covered:'Au niveau attendu',gaps:'À renforcer',pending:'À évaluer',ready:'Compétences au niveau attendu',readyHint:'Des preuves suffisantes et un niveau observé conforme ou supérieur à la référence.',gapsHint:'Compétences mesurées pouvant bénéficier de pratique et de réévaluation.',pendingHint:'Preuves vérifiées insuffisantes. Cela ne signifie pas un mauvais résultat.',emptyReady:'Aucune compétence ne satisfait encore cette référence avec des preuves vérifiées.',emptyGaps:'Aucun écart vérifiable avec les données actuelles.',emptyPending:'Toutes les compétences disposent de preuves suffisantes.',level:'Niveau observé',expected:'Objectif de formation',proof:'Preuves',notEnough:'À évaluer',importance:'Priorité pédagogique',high:'Haute',medium:'Moyenne',low:'Complémentaire',back:'Retour à l’accueil',practise:'Ouvrir mon parcours',map:'Voir la carte de carrière',disclaimer:'Cet outil compare des preuves de formation à des profils pédagogiques. Il ne mesure pas la performance professionnelle et ne prédit ni recrutement, ni promotion, ni salaire, ni réussite.',coverage:'Couverture des évaluations',coverageNote:'Il ne s’agit pas d’un score d’employabilité ni d’aptitude à une promotion.',missing:'Les preuves ne sont pas disponibles. Aucun niveau n’est estimé.',noProfile:'Aucun profil comparable. Choisissez un poste publié.',privacy:'Seules vos données autorisées dans l’entreprise ou l’espace personnel sélectionné sont utilisées.'}
} as const;

function norm(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();}
function roleName(key:string){return ROLE_WORKFLOWS[key as keyof typeof ROLE_WORKFLOWS]?.title??key.replace(/_/g,' ');}

export default async function FutureRadarPage({searchParams}:{searchParams:Promise<{position?:string}>}){
 const account=await accountNavigation();
 if(!account)redirect('/login');
 if(account.profile?.status!=='active')redirect('/profile');
 const {locale}=await localeContext(),tr=await serverTranslator(),c=copy[locale]??copy.es;
 const org=account.organization?.organization_id??null;
 const params=await searchParams;
 const selected=typeof params.position==='string'?params.position:null;
 let jobTitle:string|null=null,goalTitle:string|null=null,assignedKey:string|null=null,unavailable=false;
 if(org){
   const row=await (await import('../../lib/supabase-server')).createServerSupabase();
   const {data,error}=await row.from('organization_memberships')
     .select('job_title,career_target_title,learning_position_key')
     .eq('organization_id',org).eq('user_id',account.user.id).eq('active',true).maybeSingle();
   if(error)unavailable=true;
   else if(!data)notFound();
   else {jobTitle=data.job_title??null;goalTitle=data.career_target_title??null;assignedKey=data.learning_position_key??null;}
 }
 let person:Awaited<ReturnType<typeof trainingPerson>>=null;
 if(roleTrainingEnabled()&&!unavailable){
   try{person=await trainingPerson(account.user.id,org);if(!person)unavailable=true;}
   catch{unavailable=true;}
 }
 const profiles=person?.profiles.filter(p=>typeof p.position_key==='string'&&Object.keys(ROLE_WORKFLOWS).includes(p.position_key)&&p.expected&&p.weights)??[];
 // Prefer the latest available version, without duplicating entries in the selector.
 const unique=new Map<string,typeof profiles[number]>();
 for(const p of profiles){const old=unique.get(p.position_key);if(!old||p.version>old.version)unique.set(p.position_key,p);}
 const options=[...unique.values()].sort((a,b)=>roleName(a.position_key).localeCompare(roleName(b.position_key),locale));
 if(selected&&!unique.has(selected))notFound();
 const goalKey=goalTitle?options.find(p=>norm(roleName(p.position_key))===norm(goalTitle))?.position_key??null:null;
 const comparisonKey=selected??goalKey??(assignedKey&&unique.has(assignedKey)?assignedKey:null)??(person?.position&&unique.has(person.position)?person.position:null);
 const target=comparisonKey?unique.get(comparisonKey)??null:null;
 const comparisonSource:ComparisonSource=selected?'selected':goalKey?'goal':comparisonKey?'assigned':'none';
 // Recompute from the SAME authorized and scoped historical evidence for the chosen reference.
 const summary=person&&!unavailable?competencyProfile(person.evidence,target):null;
 const report=futureRadar(summary?.competencies??null,target);
 const routeLink='/role-training'+(org?'?organization_id='+encodeURIComponent(org):'');
 const careerLink='/role-training/career-map'+(target?'?position='+encodeURIComponent(target.position_key)+(org?'&organization_id='+encodeURIComponent(org):''):(org?'?organization_id='+encodeURIComponent(org):''));
 const originLabel=comparisonSource==='goal'?c.goalSource:comparisonSource==='selected'?c.selectedSource:comparisonSource==='assigned'?c.assignedSource:c.noneSource;
 function rows(title:string,hint:string,list:readonly FutureRadarRow[],empty:string,kind:'ready'|'gap'|'pending'){
  return <section className={styles.panel} aria-label={title}>
   <div className={styles.panelHead}><h2>{title}</h2><p>{hint}</p></div>
   {list.length?<ul className={styles.skills}>{list.map(s=><li key={s.key} className={styles.skill}>
    <div className={styles.skillTop}><strong>{tr(s.name)}</strong><span className={styles.priority}>{c.importance}: {s.weight==='high'?c.high:s.weight==='low'?c.low:c.medium}</span></div>
    <div className={styles.skillLevels}><span>{c.level}: <b>{s.level===null?c.notEnough:s.level+'/4'}</b></span><span>{c.expected}: <b>{s.expected}/4</b></span></div>
    <div className={styles.track} role="img" aria-label={tr(s.name)+': '+(s.level===null?c.notEnough:c.level+' '+s.level+'/4')+', '+c.expected+' '+s.expected+'/4'}>
     <span className={styles.expectedMark} style={{left:String(Math.min(100,s.expected*25))+'%'}}/>
     {s.level!==null&&<span className={kind==='gap'?styles.gapFill:styles.fill} style={{width:String(s.level*25)+'%'}}/>}
    </div>
    <span className={styles.proof}>{c.proof}: {s.count}</span>
   </li>)}</ul>:<p className={styles.empty}>{empty}</p>}
  </section>;
 }
 return <LocalizedContent><main className={'wrap '+styles.page}>
  <header className={styles.hero}>
   <span className={styles.eyebrow}>{c.eyebrow}</span><h1>{c.title}</h1><p>{c.lead}</p>
   <Link className={styles.back} prefetch={false} href="/inicio?vista=alumno">{c.back}</Link>
  </header>
  <div className={styles.identity}>
   <div><small>{c.current}</small><strong translate="no">{jobTitle??c.currentUnknown}</strong></div>
   <div><small>{c.goal}</small><strong translate="no">{goalTitle??c.goalUnknown}</strong></div>
   <div><small>{c.route}</small><strong translate="no">{assignedKey?roleName(assignedKey):person?.position?roleName(person.position):c.routeUnknown}</strong></div>
  </div>
  <section className={styles.choose} aria-label={c.compare}>
   <div><h2>{c.compare}: <span translate="no">{target?roleName(target.position_key):'—'}</span></h2><p>{originLabel}</p></div>
   {options.length?<form action="/radar-profesional" method="get">
    <label htmlFor="radar-role">{c.choose}</label>
    <select id="radar-role" name="position" defaultValue={target?.position_key??''} required>
     <option value="" disabled>{c.choose}</option>
     {options.map(p=><option key={p.position_key} value={p.position_key} translate="no">{roleName(p.position_key)}</option>)}
    </select>
    <Button variant="secondary" type="submit">{c.submit}</Button>
   </form>:<p role="status">{c.noRoles}</p>}
  </section>
  {unavailable||!roleTrainingEnabled()||report.status==='unavailable'?<p role="status" className={styles.notice}>{c.missing}</p>:
    report.status==='no-profile'?<p role="status" className={styles.notice}>{c.noProfile}</p>:<>
    <div className={styles.metrics}>
     <div><strong>{report.measured}<small>/{report.required}</small></strong><span>{c.evidence}</span></div>
     <div><strong>{report.achieved}</strong><span>{c.covered}</span></div>
     <div><strong>{report.gaps.length}</strong><span>{c.gaps}</span></div>
     <div><strong>{report.unmeasured.length}</strong><span>{c.pending}</span></div>
    </div>
    <p className={styles.coverage}>{c.coverage}: {report.measured} / {report.required}. {c.coverageNote}</p>
    <div className={styles.grid}>
     {rows(c.ready,c.readyHint,report.strengths,c.emptyReady,'ready')}
     {rows(c.gaps,c.gapsHint,report.gaps,c.emptyGaps,'gap')}
    </div>
    {rows(c.pending,c.pendingHint,report.unmeasured,c.emptyPending,'pending')}
   </>}
  <nav className={styles.actions} aria-label={c.practise}>
   <Link href={routeLink} className={styles.primary}>{c.practise}</Link>
   <Link href={careerLink} className={styles.secondary}>{c.map}</Link>
  </nav>
  <p className={styles.disclaimer}>{c.disclaimer} {c.privacy}</p>
 </main></LocalizedContent>;
}
