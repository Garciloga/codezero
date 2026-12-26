import LocalizedServer from "../localization/server";
import Link from 'next/link';
import type {ReactNode} from 'react';
import {teamHubLinks,teamHubResultMessage} from '../../../lib/orbit-team-hub';
import styles from '../orbit-surface.module.css';
import LineIcon from '../line-icon';

/** Icon per destination, chosen from the path; unknown paths fall back to a neutral icon. */
const HUB_ICONS:[RegExp,string][]=[[/mi-trayectoria|vista=red/,'route'],[/vista=alumno/,'progress'],[/tasks/,'task'],[/suite-360/,'dashboard'],[/people/,'people'],[/progress/,'progress'],[/organigram|hierarchy|org-chart/,'hierarchy'],[/skills/,'competency'],[/assign/,'assignment'],[/monthly/,'presentation'],[/settings/,'settings'],[/invite/,'invite'],[/permissions/,'permissions'],[/analytics/,'analytics']];
const hubIcon=(href:string)=>HUB_ICONS.find(([re])=>re.test(href))?.[1]??'navigate';

type OwnProgress={percent:number|null;completed:number;total:number;pending:number}|null;
/** Accepts own progress only, never the organization's full roster. */
export default function OrbitTeamHub({organizationId,organizationName,role,own,controls,peers,result,heroActions}:{
 organizationId:string;organizationName:string;role:string;own:OwnProgress;controls:ReactNode;peers:ReactNode;result?:string;heroActions?:ReactNode;
}){
 const percent=own&&Number.isSafeInteger(own.total)&&own.total>0&&typeof own.percent==='number'&&Number.isFinite(own.percent)&&own.percent>=0&&own.percent<=100?own.percent:null;
 const assigned=own&&Number.isSafeInteger(own.total)&&own.total>=0?own.total:null;
 const completed=own&&assigned!==null&&Number.isSafeInteger(own.completed)&&own.completed>=0&&own.completed<=assigned?own.completed:null;
 return <LocalizedServer><main className={'wrap '+styles.surface} style={{paddingBlock:24}}>
  <header className={styles.hero}><p className={styles.eyebrow}>GARCILOGA · EQUIPOS</p><h1>Mi espacio de equipo</h1><p className={styles.muted}><span translate="no">{organizationName}</span> · Tu aprendizaje y la gestión de personas tienen accesos separados.</p>{heroActions&&<div className={styles.heroActions}>{heroActions}</div>}</header>
  {result&&<p className={styles.notice} role="status">{teamHubResultMessage(result)}</p>}
  <section className={styles.panel}><h2>Mi progreso como integrante</h2><p className={styles.muted}>Este resumen corresponde exclusivamente a tus asignaciones; dirigir un equipo no modifica tu progreso personal.</p>
   <div className={styles.metrics}>{[['Mi avance',percent===null?'Sin datos':percent+'%'],['Mis actividades asignadas',assigned===null?'Sin datos':assigned],['Mis actividades completadas',completed===null?'Sin datos':completed],['Mis pendientes',own&&Number.isSafeInteger(own.pending)&&own.pending>=0?own.pending:'Sin datos']].map(([label,value])=><article className={styles.metric} key={label}><span>{label}</span><strong>{value}</strong></article>)}</div>
  </section>
  {teamHubLinks(organizationId,role).map(group=><section className={styles.panel} key={group.title}><h2>{group.title}</h2><nav className={styles.hubTiles} aria-label={group.title}>{group.items.map(([label,href])=><Link className={styles.hubTile} prefetch={false} key={href} href={href}><span className={styles.hubTileIcon} aria-hidden="true"><LineIcon kind={hubIcon(href)} size={20}/></span><span className={styles.hubTileLabel}>{label}</span><span className={styles.hubTileArrow} aria-hidden="true">→</span></Link>)}</nav></section>)}
  {controls}
  <section className={styles.panel}><h2>Progreso compartido en mis equipos</h2><p className={styles.muted}>Las tarjetas aparecen únicamente cuando la visibilidad está habilitada y el servicio autoriza tu acceso. Su ausencia no indica bajo desempeño.</p>{peers}</section>
 </main></LocalizedServer>;
}
