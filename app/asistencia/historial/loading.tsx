import s from "../asistencia.module.css";
import {localeContext} from "../../../lib/localization/server";
import {historyText} from "../../../lib/horizonte/attendance-history";

export default async function Loading(){
 const t=historyText((await localeContext()).locale);
 return <main className={s.page} aria-busy="true">
  <section className={s.panel}><h2>{t("Cargando historial de asistencia…")}</h2>
   <p className={s.muted} role="status">{t("Consultando turnos, marcas y registros del periodo.")}</p></section>
 </main>;
}
