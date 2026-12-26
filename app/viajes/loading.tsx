import {serverTranslator} from "../../lib/localization/server";
import s from "../documentos/documentos.module.css";
export default async function Loading() {
  const t = await serverTranslator();
  return <main className={s.page} aria-busy="true"><section className={s.panel}><h2>{t("Cargando…")}</h2><p className={s.muted} role="status">{t("Consultando tus registros.")}</p></section></main>;
}
