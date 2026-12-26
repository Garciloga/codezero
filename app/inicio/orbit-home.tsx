import {DashboardValue} from '../components/platform-value';
import LocalizedContent from '../components/localization/server';
import Link from 'next/link';
import type {CSSProperties} from 'react';
import type {StudentHomeData} from './student-home';
import LineIcon from '../components/line-icon';
import FocusSession from '../components/focus-session';
import {detroidEnabled} from '../../lib/detroid/server';
import styles from '../components/orbit-surface.module.css';
import hub from './orbit-action-hub.module.css';
import OrbitWelcomeWizard from '../components/orbit-welcome-wizard';
import {orbitPeerEndorsementsEnabled} from '../../lib/orbit-peer-feature';
import {evolutionMonthlyEnabled} from '../../lib/evolution/monthly-evolution';
import {internalMissionsEnabled} from '../../lib/evolution/mission-market';
import {mobileToolboxPaused} from '../../lib/mobile-release';
import pocket from './pocket-entry.module.css';

/** Orbit X 3.0: private, evidence-driven executive home shared by PC and Android WebView. */
export default function OrbitHome({data,userId,details}:{data:StudentHomeData;userId?:string;details:React.ReactNode}){
 const position=data.position,progress=position?.percent;
 const percent=typeof progress==='number'&&Number.isFinite(progress)&&progress>=0&&progress<=100?progress:null;
 const href=position?.nextHref??data.pickPositionHref;
 const prisma=detroidEnabled();
 const futureCopy={es:{title:'Radar de futuro profesional',description:'Explora tus próximos pasos con evidencias',action:'Explorar mi futuro profesional'},en:{title:'Professional Future Radar',description:'Explore your next steps with evidence',action:'Explore my professional future'},pt:{title:'Radar de futuro profissional',description:'Explore seus próximos passos com evidências',action:'Explorar meu futuro profissional'},fr:{title:'Radar de futur professionnel',description:'Explorez vos prochaines étapes avec des preuves',action:'Explorer mon avenir professionnel'}}[data.locale??'es'];
 // A reviewed skill level is not a certification, and 0/4 is not missing data.
 const skills=data.evidenceUnavailable?[]:data.competencies
  .filter(c=>c.count>=3&&Number.isInteger(c.level)&&c.level>=0&&c.level<=4)
  .slice().sort((a,b)=>b.level-a.level||a.name.localeCompare(b.name)).slice(0,4);
 const courses=data.courses?.status==='ready'?data.courses.courses.slice(0,3):[];
 const recent=data.academic?.recent?.slice(0,3)??[];
 const shortcuts=[
  {label:'Mis rutas',href:data.pickPositionHref,icon:'route',description:'Continuar aprendizaje'},
  {label:{es:'Desarrollo integral',en:'Development Suite',pt:'Desenvolvimento integral',fr:'Développement intégral'}[data.locale??'es'],href:'/suite-desarrollo',icon:'navigate',description:{es:'10 herramientas para crecer',en:'10 tools to grow',pt:'10 ferramentas para crescer',fr:'10 outils pour progresser'}[data.locale??'es']},
  {label:'Portafolio',href:'/portfolio',icon:'passport',description:'Mis evidencias'},
  {label:{es:'Logros compartibles',en:'Shareable achievements',pt:'Conquistas compartilháveis',fr:'Réalisations à partager'}[data.locale??'es'],href:'/logros-compartibles',icon:'trophy',description:{es:'Evidencias y certificados verificables',en:'Verifiable evidence and certificates',pt:'Evidências e certificados verificáveis',fr:'Preuves et certificats vérifiables'}[data.locale??'es']},
  {label:'Competencias',href:'/competencies',icon:'competency',description:'Evidencia revisada'},
  {label:futureCopy.title,href:'/radar-profesional',icon:'analytics',description:futureCopy.description},
  ...(evolutionMonthlyEnabled()?[{label:{es:'Mi Evolución',en:'My Evolution',pt:'Minha Evolução',fr:'Mon Évolution'}[data.locale??'es'],href:'/mi-evolucion',icon:'progress',description:{es:'Descubre tu desarrollo mes a mes',en:'Your progress month by month',pt:'Seu desenvolvimento mês a mês',fr:'Votre progression mois après mois'}[data.locale??'es']}]:[]),
  ...(internalMissionsEnabled()?[{label:{es:'Misiones',en:'Missions',pt:'Missões',fr:'Missions'}[data.locale??'es'],href:'/misiones',icon:'navigate',description:{es:'Trabajo real con rúbrica',en:'Real work with a rubric',pt:'Trabalho real com rubrica',fr:'Travail réel avec grille'}[data.locale??'es']}]:[]),
  ...(prisma?[{label:'Prisma',href:'/detroid',icon:'prisma',description:'Decisiones y práctica'}]:[]),
  {label:'Analítica',href:'/analytics',icon:'analytics',description:'Consultar mi progreso'},
  ...((data.organizationId&&orbitPeerEndorsementsEnabled())?[{label:'Reconocimientos',href:'/teams/'+data.organizationId+'/endorsements',icon:'trophy',description:'Respaldos con consentimiento'}]:[]),
  {label:'Mis cursos',href:'/courses',icon:'learning',description:'Lecturas publicadas'},
 ];
 const language=data.locale??'es';
 const premiumCopy={
  es:{badge:'TU DESARROLLO, EN UN SOLO LUGAR',overview:'Tu progreso de hoy',overviewDetail:'Resultados reales de tu ruta y tus evidencias',quick:'Accesos rápidos',learning:'Aprender',prisma:'Prisma',route:'Mi ruta',team:'Equipos',skills:'Competencias',practice:'Practicar',lessons:'Lecciones completadas',certificates:'Certificados obtenidos',strengths:'Fortalezas verificadas',notAvailable:'No disponible',nextActions:'Tus próximas acciones',allTools:'Explora más herramientas'},
  en:{badge:'YOUR DEVELOPMENT, IN ONE PLACE',overview:'Your progress today',overviewDetail:'Real results from your route and evidence',quick:'Quick access',learning:'Learn',prisma:'Prisma',route:'My path',team:'Teams',skills:'Skills',practice:'Practice',lessons:'Lessons completed',certificates:'Certificates earned',strengths:'Verified strengths',notAvailable:'Unavailable',nextActions:'Your next steps',allTools:'Explore more tools'},
  pt:{badge:'SEU DESENVOLVIMENTO EM UM SÓ LUGAR',overview:'Seu progresso hoje',overviewDetail:'Resultados reais da sua rota e das suas evidências',quick:'Acesso rápido',learning:'Aprender',prisma:'Prisma',route:'Minha rota',team:'Equipes',skills:'Competências',practice:'Praticar',lessons:'Lições concluídas',certificates:'Certificados obtidos',strengths:'Pontos fortes verificados',notAvailable:'Indisponível',nextActions:'Próximas ações',allTools:'Explore mais ferramentas'},
  fr:{badge:'VOTRE DÉVELOPPEMENT AU MÊME ENDROIT',overview:'Votre progression du jour',overviewDetail:'Résultats réels de votre parcours et de vos preuves',quick:'Accès rapide',learning:'Apprendre',prisma:'Prisma',route:'Mon parcours',team:'Équipes',skills:'Compétences',practice:'Pratiquer',lessons:'Leçons terminées',certificates:'Certificats obtenus',strengths:'Points forts vérifiés',notAvailable:'Indisponible',nextActions:'Vos prochaines étapes',allTools:'Explorer les autres outils'}
 }[language];
 const topShortcuts=[
  {label:premiumCopy.learning,href:'/courses',icon:'learning'},
  prisma?{label:premiumCopy.prisma,href:'/detroid',icon:'prisma'}:{label:premiumCopy.practice,href:'/weekly-cases',icon:'task'},
  {label:premiumCopy.route,href,icon:'route'},
  ...(data.canViewTeam&&data.organizationId?[{label:premiumCopy.team,href:'/teams/'+encodeURIComponent(data.organizationId),icon:'team'}]:[{label:premiumCopy.skills,href:'/competencies',icon:'competency'}])
 ];
 /** Merged access: tools already offered as quick links are not repeated below. */
 const moreTools=shortcuts.filter(link=>!topShortcuts.some(top=>top.href===link.href));
 return <LocalizedContent><div className={styles.surface + ' ' + hub.home} data-experience="orbit-x" data-orbit-version="3" data-premium-glass="inicio" data-vision-master="personal">
  {!mobileToolboxPaused()&&<nav className={pocket.entry} aria-label="Acceso móvil a Garciloga Pocket">
    <div><span className={pocket.eyebrow}>GARCILOGA POCKET</span>
     <strong>{{es:'Un momento, una acción',en:'One moment, one action',pt:'Um momento, uma ação',fr:'Un moment, une action'}[language]}</strong></div>
    <Link prefetch={false} href="/mobile">{{es:'Abrir Pocket',en:'Open Pocket',pt:'Abrir Pocket',fr:'Ouvrir Pocket'}[language]} <LineIcon kind="navigate" size={16}/></Link>
   </nav>}
  <header className={styles.hero + ' ' + styles.heroDesktop + ' ' + hub.welcome}>
   <div className={styles.heroCopy}>
    <p className={styles.eyebrow} data-hz-desktop>GARCILOGA · {data.dateLabel}</p>
    <h1 data-hz-desktop>{data.greeting}, <span translate="no">{data.name}</span>.</h1>
    <p className={styles.muted}>Tu próximo paso conecta aprendizaje, práctica y desarrollo profesional.</p>
    <span className={hub.heroBadge} data-hz-desktop><LineIcon kind="progress" size={16}/> {premiumCopy.badge}</span>
    <div className={styles.actions}><Link prefetch={false} className={styles.button} href={href}>{position?.nextTitle?'Continuar aprendizaje':'Explorar mi ruta'} →</Link><Link prefetch={false} className={styles.button} href="/analytics">Ver mi avance</Link></div>
   </div>
   <aside className={styles.heroSpotlight} aria-label="Tu siguiente paso">
    <span className={styles.heroSpotlightLabel}>TU AVANCE PROFESIONAL</span>
    <span className={hub.heroRing} style={{'--glass-route-progress':(percent??0)+'%'} as CSSProperties} role="img" aria-label={percent===null?premiumCopy.notAvailable:'Progreso de ruta '+percent+'%'}><strong>{percent===null?'—':percent+'%'}</strong></span>
    <p>{percent===null?'Avance de ruta no disponible':position?.title??'Mi ruta de desarrollo'}</p>
    <Link prefetch={false} href={href}>Continuar ahora <LineIcon kind="navigate" size={16}/></Link>
   </aside>
  </header>
  {userId && <OrbitWelcomeWizard userId={userId} locale={data.locale} signals={{view:'personal',positionTitle:position?.title??null,nextTitle:position?.nextTitle??null,nextHref:href,pickPositionHref:data.pickPositionHref,routeProgress:percent,learningUnavailable:data.learningUnavailable,unread:data.unread,evidenceUnavailable:data.evidenceUnavailable,verifiedSkills:skills.length,canViewTeam:data.canViewTeam}}/> }

  <section className={hub.premiumOverview} aria-labelledby="premium-overview-title">
   <div className={hub.premiumHeader}>
    <div><p className={hub.kicker}>GARCILOGA · INICIO</p><h2 id="premium-overview-title">{premiumCopy.overview}</h2><p>{premiumCopy.overviewDetail}</p></div>
    <Link prefetch={false} className={hub.premiumDetailLink} href="/analytics"><LineIcon kind="analytics" size={16}/> {language==='es'?'Ver analítica':language==='en'?'View analytics':language==='pt'?'Ver análise':'Voir l’analyse'}</Link>
   </div>
   <div className={hub.premiumStats}>
    <Link prefetch={false} href={href} className={hub.premiumStat}><span className={hub.premiumStatIcon}><LineIcon kind="learning" size={20}/></span><strong>{position?.done==null?'—':position.done+'/'+position.total}</strong><small>{premiumCopy.lessons}</small></Link>
    <Link prefetch={false} href="/certificates" className={hub.premiumStat}><span className={hub.premiumStatIcon}><LineIcon kind="certificate" size={20}/></span><strong>{data.certificates===null?'—':data.certificates}</strong><small>{premiumCopy.certificates}</small></Link>
    <Link prefetch={false} href="/competencies" className={hub.premiumStat}><span className={hub.premiumStatIcon}><LineIcon kind="competency" size={20}/></span><strong>{data.evidenceUnavailable?'—':data.strengths.length}</strong><small>{premiumCopy.strengths}</small></Link>
   </div>
   <div className={hub.quickHeader}><h2>{premiumCopy.quick}</h2></div>
   <nav className={hub.premiumQuick} aria-label={premiumCopy.quick}>
    {topShortcuts.map(item=><Link prefetch={false} href={item.href} key={item.label} className={hub.premiumQuickLink}>
     <span className={hub.premiumQuickIcon}><LineIcon kind={item.icon} size={24}/></span><strong>{item.label}</strong>
    </Link>)}
   </nav>
  </section>
  <div className={hub.quickHeader}><h2>{premiumCopy.nextActions}</h2></div>
  <section className={hub.actionHub} aria-label="Tus siguientes acciones">
   <Link prefetch={false} className={hub.actionCard + ' ' + hub.actionPrimary} href={href}>
    <span className={hub.actionEyebrow}><LineIcon kind="progress"/> CONTINÚA DONDE LO DEJASTE</span>
    <strong>{position?.nextTitle??(data.learningUnavailable?'Ruta no disponible':position?.title??'Descubre tu siguiente ruta')}</strong>
    <span className={hub.actionDescription}>{position?.title??(data.learningUnavailable?'Consulta tu ruta para reintentar':'Explora los programas publicados')}</span>
    {percent!==null&&<><span className={hub.progressTrack} role="img" aria-label={'Avance de ruta: '+percent+'%'}><span style={{width:percent+'%'}}/></span><span className={hub.actionDescription}>{position?.done} de {position?.total} lecciones · {percent}%</span></>}
    <span className={hub.actionButton}>Continuar <LineIcon kind="navigate" size={16}/></span>
   </Link>
   <Link prefetch={false} className={hub.actionCard} href="/weekly-cases">
    <span className={hub.actionEyebrow}><LineIcon kind="task"/> PRÁCTICA</span>
    <strong>Retos de aprendizaje</strong>
    <span className={hub.actionDescription}>Explora los casos disponibles y pon a prueba tus decisiones.</span>
    <span className={hub.actionFooter}>Ver retos <LineIcon kind="navigate" size={16}/></span>
   </Link>
   <Link prefetch={false} className={hub.actionCard} href="/notifications">
    <span className={hub.actionEyebrow}><LineIcon kind="bell"/> TUS AVISOS</span>
    <strong>{data.unread===null?'No disponibles':data.unread===0?'Estás al día':data.unread+' sin leer'}</strong>
    <span className={hub.actionDescription}>{data.unread===null?'No pudimos consultar los avisos':data.unread===0?'Consulta las novedades de tu cuenta':'Tienes novedades pendientes de revisar'}</span>
    <span className={hub.actionFooter}>Abrir notificaciones <LineIcon kind="navigate" size={16}/></span>
   </Link>
  </section>

  <div className={hub.midGrid}>
   <section className={hub.panel} aria-labelledby="orbit-skills-title">
    <div className={hub.sectionHeading}><div><p className={hub.kicker}>INTELIGENCIA DE COMPETENCIAS</p><h2 id="orbit-skills-title">Tus competencias</h2></div><Link prefetch={false} href="/competencies">Ver todas <LineIcon kind="navigate" size={16}/></Link></div>
    {data.evidenceUnavailable?<p role="status" className={hub.empty}>No pudimos consultar tus competencias en este momento.</p>:
     skills.length?<div className={hub.skillGrid}>{skills.map((skill,index)=>{
      const score=skill.level*25;
      return <Link prefetch={false} href="/competencies" key={skill.name} className={hub.skillCard}>
       <span className={hub.skillRing} data-tone={String(index%4)} style={{'--orbit-skill-progress':score+'%'} as CSSProperties} role="img" aria-label={skill.name+': nivel revisado '+skill.level+' de 4'}>
        <span>{skill.level}<small>/4</small></span>
       </span>
       <strong>{skill.name}</strong>
       <small>Nivel con evidencia revisada</small>
      </Link>;
     })}</div>:<p className={hub.empty}>Tus competencias aparecerán cuando tengan al menos tres evidencias válidas revisadas. No estimamos niveles.</p>}
   </section>
   <section className={hub.panel} aria-labelledby="orbit-route-title">
    <div className={hub.sectionHeading}><div><p className={hub.kicker}>TU TRAYECTORIA</p><h2 id="orbit-route-title">Mi ruta actual</h2></div></div>
    <Link prefetch={false} href={href} className={hub.routeLink}>
     <span className={hub.routeIcon}><LineIcon kind="route" size={24}/></span>
     <span className={hub.routeCopy}><strong>{position?.title??'Explora tu próxima ruta'}</strong><small>{position?.done==null?'Consulta las actividades disponibles':position.done+' de '+position.total+' lecciones completadas'}</small></span>
     <span className={hub.routeValue}>{percent===null?'—':percent+'%'}</span>
     <LineIcon kind="navigate" size={16}/>
    </Link>
    <p className={hub.footnote}>El avance de lecciones y los niveles de competencia son medidas distintas. Una ruta completada no emite certificados automáticamente.</p>
    <Link prefetch={false} className={hub.textLink} href="/radar-profesional"><LineIcon kind="analytics"/> {futureCopy.action}</Link>
    {evolutionMonthlyEnabled()&&<Link prefetch={false} className={hub.textLink} href="/mi-evolucion"><LineIcon kind="progress"/> {{es:'Revisar Mi Evolución',en:'Review My Evolution',pt:'Revisar Minha Evolução',fr:'Voir Mon Évolution'}[data.locale??'es']}</Link>}
    <Link prefetch={false} className={hub.textLink} href="/certificates"><LineIcon kind="certificate"/> Mis certificados: {data.certificates===null?'no disponibles':data.certificates}</Link>
   </section>
  </div>

  <section className={hub.panel} aria-labelledby="orbit-shortcuts-title">
   <div className={hub.sectionHeading}><div><p className={hub.kicker}>A UN TOQUE</p><h2 id="orbit-shortcuts-title">{premiumCopy.allTools}</h2></div></div>
   <nav className={hub.shortcutGrid} aria-label="Accesos rápidos a las funciones de Garciloga">
    {moreTools.map(link=><Link prefetch={false} href={link.href} key={link.label} className={hub.shortcut}>
     <span className={hub.shortcutIcon}><LineIcon kind={link.icon} size={24}/></span>
     <strong>{link.label}</strong><small>{link.description}</small>
    </Link>)}
   </nav>
  </section>

  <DashboardValue view="personal" locale={language}/>
  <div className={hub.bottomGrid}>
   <section className={hub.panel} aria-labelledby="orbit-recommend-title">
    <div className={hub.sectionHeading}><div><p className={hub.kicker}>TU SIGUIENTE APRENDIZAJE</p><h2 id="orbit-recommend-title">Continúa leyendo</h2></div><Link prefetch={false} href="/courses">Catálogo <LineIcon kind="navigate" size={16}/></Link></div>
    {data.courses?.status==='unavailable'?<p role="status" className={hub.empty}>Los cursos publicados no están disponibles por ahora.</p>:
     courses.length?<div className={hub.courseGrid}>{courses.map(course=><Link prefetch={false} className={hub.courseCard} key={course.href} href={course.href}>
      <span className={hub.courseIcon}><LineIcon kind="learning"/></span><strong>{course.title}</strong>
      <span className={hub.progressTrack} role="img" aria-label={'Lectura: '+course.percent+'%'}><span style={{width:course.percent+'%'}}/></span>
      <small>{course.read} de {course.total} lecciones leídas · {course.percent}%</small>
     </Link>)}</div>:<p className={hub.empty}>No tienes cursos en lectura en este momento. Explora el catálogo para empezar uno nuevo.</p>}
    <p className={hub.footnote}>La lectura de cursos no acredita competencias ni certificados.</p>
   </section>
   <section className={hub.panel} aria-labelledby="orbit-activity-title">
    <div className={hub.sectionHeading}><div><p className={hub.kicker}>MOVIMIENTO REAL</p><h2 id="orbit-activity-title">Actividad reciente</h2></div><Link prefetch={false} href="/notifications">Avisos <LineIcon kind="navigate" size={16}/></Link></div>
    {recent.length?<ul className={hub.activityList}>{recent.map(item=><li key={item.id}><span className={hub.activityIcon}><LineIcon kind="history"/></span><div><Link prefetch={false} href={item.href}>{item.title}</Link><small>Entrega registrada · no equivale a aprobación</small></div></li>)}</ul>:
     data.notices.length?<ul className={hub.activityList}>{data.notices.slice(0,3).map(item=><li key={item.id}><span className={hub.activityIcon}><LineIcon kind="bell"/></span><div><Link prefetch={false} href={item.href}>{item.title}</Link><small>Aviso de tu cuenta</small></div></li>)}</ul>:
     <p className={hub.empty}>Todavía no hay actividad reciente disponible para mostrar.</p>}
   </section>
  </div>

  <div className={hub.bottomGrid}>
  <section className={hub.panel} aria-label="Tu espacio de concentración"><FocusSession routeHref={href} simulatorEnabled={prisma}/></section>
  {prisma&&<section className={hub.prismaPanel}><div><p className={hub.kicker}>GARCILOGA PRISMA</p><h2>Aprende de tus decisiones</h2><p>Explora experiencias de práctica y revisa sus consecuencias. Las simulaciones no certifican competencias por sí mismas.</p></div><Link prefetch={false} href="/detroid" data-orbit-cta="prisma" className={hub.prismaLaunch}>Abrir Prisma <LineIcon kind="navigate" size={16}/></Link></section>}
  </div>
  <details className={styles.panel + ' ' + hub.detail}><summary>Herramientas y análisis detallados de mi desarrollo</summary>{details}</details>
 </div></LocalizedContent>;
}


