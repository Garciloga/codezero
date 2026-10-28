import {BI_COMPARISON_REASONS,type OrbitBusinessView} from '../../lib/orbit-bi-view';
import {organizationComparisonRows} from '../../lib/orbit-business-comparison';
import styles from './orbit-surface.module.css';

/** Server-side only: consumes the already authorized, aggregate-only BI view.
 * The table cannot request team or individual drilldowns. */
export default function OrbitBusinessComparison({data,locale}:{data:OrbitBusinessView;locale:string}){
 const rows=organizationComparisonRows(data);
 if(rows.length===0)return null;
 const display=(v:number|null)=>v===null?'Sin datos':v.toLocaleString(locale);
 const delta=(v:number|null)=>v===null?'—':(v>0?'+':'')+v.toLocaleString(locale)+'%';
 return <section className={styles.panel} aria-label="Comparativa empresarial autorizada">
  <h2>Comparativa organizacional · dos periodos UTC</h2>
  <p className={styles.muted}>Únicamente indicadores de toda la organización, sin equipos, cohortes ni personas. La variación se muestra solo cuando la fuente considera comparables ambos periodos.</p>
  <div className={styles.scroll}>
   <table>
    <caption className={styles.muted}>Comparación de ventanas de {data.period.days} días: {data.period.previousFrom} a {data.period.previousTo} y {data.period.from} a {data.period.to} (UTC).</caption>
    <thead><tr><th scope="col">Indicador</th><th scope="col">Unidad</th><th scope="col">Periodo anterior</th><th scope="col">Periodo actual</th><th scope="col">Variación</th><th scope="col">Estado</th></tr></thead>
    <tbody>{rows.map(row=><tr key={row.key}>
      <th scope="row">{row.label}</th>
      <td>{row.unit}</td>
      <td><strong>{display(row.previous)}</strong><small> · {row.previousCoverage} días</small></td>
      <td><strong>{display(row.current)}</strong><small> · {row.currentCoverage} días</small></td>
      <td>{delta(row.changePct)}</td>
      <td>{BI_COMPARISON_REASONS[row.comparisonStatus]}</td>
    </tr>)}</tbody>
   </table>
  </div>
  <p className={styles.muted}>«Sin datos» no equivale a cero. Las fotografías de personas no se acumulan entre días y estas cifras no acreditan competencias profesionales.</p>
 </section>;
}
