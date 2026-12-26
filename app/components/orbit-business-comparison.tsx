import {BI_COMPARISON_REASONS,type OrbitBusinessView} from '../../lib/orbit-bi-view';
import {organizationComparisonRows} from '../../lib/orbit-business-comparison';
import styles from './orbit-surface.module.css';
import {serverTranslator} from '../../lib/localization/server';

/** Server-side only: consumes the already authorized, aggregate-only BI view.
 * The table cannot request team or individual drilldowns. */
export default async function OrbitBusinessComparison({data,locale}:{data:OrbitBusinessView;locale:string}){
 const t=await serverTranslator();
 const rows=organizationComparisonRows(data);
 if(rows.length===0)return null;
 const comparable=rows.filter(row=>row.changePct!==null).length;
 const coverage=(value:string)=>value==='—'?t('Sin cobertura disponible'):value+' '+t('días');
 const display=(v:number|null)=>v===null?t('Sin datos'):v.toLocaleString(locale);
 const delta=(v:number|null)=>v===null?'—':(v>0?'+':'')+v.toLocaleString(locale)+'%';
 return <section className={styles.panel} aria-label={t('Comparativa empresarial autorizada')}>
  <h2>{t('Comparativa organizacional · dos periodos UTC')}</h2>
  <p className={styles.muted}>{t('Únicamente indicadores de toda la organización, sin equipos, cohortes ni personas. La variación se muestra solo cuando la fuente considera comparables ambos periodos.')}</p>
  <p className={styles.notice}>{t('Indicadores con variación comparable:')} <strong>{comparable} / {rows.length}</strong>. {t('Las comparaciones no disponibles muestran su motivo; nunca se sustituyen por cero.')}</p>
  <div className={`${styles.scroll} ${styles.comparisonDesktop}`}>
   <table>
    <caption className={styles.muted}>{t('Ventana anterior:')} {data.period.previousFrom} — {data.period.previousTo} · {t('Ventana actual:')} {data.period.from} — {data.period.to} (UTC, {data.period.days} {t('días')}).</caption>
    <thead><tr><th scope="col">{t('Indicador')}</th><th scope="col">{t('Unidad')}</th><th scope="col">{t('Periodo anterior')}</th><th scope="col">{t('Periodo actual')}</th><th scope="col">{t('Variación')}</th><th scope="col">{t('Estado')}</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.key}>
      <th scope="row">{t(row.label)}</th>
      <td>{t(row.unit)}</td>
      <td><strong>{display(row.previous)}</strong><small> · {coverage(row.previousCoverage)}</small></td>
      <td><strong>{display(row.current)}</strong><small> · {coverage(row.currentCoverage)}</small></td>
      <td>{delta(row.changePct)}</td>
      <td>{t(BI_COMPARISON_REASONS[row.comparisonStatus])}</td>
    </tr>)}</tbody>
   </table>
  </div>
  {/* The same approved DTO drives both layouts: no second read or private rows. */}
  <p className={styles.comparisonMobilePeriod}>{t('Ventana anterior:')} {data.period.previousFrom} — {data.period.previousTo} · {t('Ventana actual:')} {data.period.from} — {data.period.to} (UTC).</p>
  <ul className={styles.comparisonMobileCards} aria-label={t('Comparativa empresarial autorizada')}>
   {rows.map(row=><li className={styles.comparisonMobileCard} key={row.key}>
    <div className={styles.comparisonCardHeader}><h3>{t(row.label)}</h3><small>{t(row.unit)}</small></div>
    <dl className={styles.comparisonCardMetrics}>
     <div><dt>{t('Periodo actual')}</dt><dd><strong>{display(row.current)}</strong><small>{coverage(row.currentCoverage)}</small></dd></div>
     <div><dt>{t('Periodo anterior')}</dt><dd><strong>{display(row.previous)}</strong><small>{coverage(row.previousCoverage)}</small></dd></div>
     <div><dt>{t('Variación')}</dt><dd className={styles.comparisonCardDelta} data-available={row.changePct!==null}>{delta(row.changePct)}</dd></div>
    </dl>
    <p className={styles.comparisonCardState}>{t('Estado')}: <strong>{t(BI_COMPARISON_REASONS[row.comparisonStatus])}</strong></p>
   </li>)}
  </ul>
  <p className={styles.muted}>{t('«Sin datos» no equivale a cero. Las fotografías de personas no se acumulan entre días y estas cifras no acreditan competencias profesionales.')}</p>
 </section>;
}
