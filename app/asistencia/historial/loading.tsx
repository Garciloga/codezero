import s from "../asistencia.module.css";

export default function Loading(){
 return <main className={s.page} aria-busy="true">
  <section className={s.panel}><h2>Cargando historial de asistencia…</h2>
   <p className={s.muted} role="status">Consultando turnos, marcas y registros del periodo.</p></section>
 </main>;
}
