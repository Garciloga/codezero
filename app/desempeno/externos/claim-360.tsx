"use client";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import s from "../desempeno.module.css";

// Included 360 cycles are claimed on /desempeno/360, where the real group (12..100 seated people)
// is built; the database counts that group instead of a number typed on screen.
export function Claim360Cycle({ cycleId, claimed }: { cycleId: string; claimed: boolean }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  if (claimed) return <p className={s.ok}>{t("Este ciclo usa un ciclo 360° incluido en tu plan: no genera cobro.")}</p>;
  return <p className={s.muted}>{t("Para usar un ciclo 360° incluido en tu plan, arma el grupo y ábrelo en «Ciclos 360° de equipo».")}{" "}
    <a className={s.link} href={`/desempeno/360?ciclo=${encodeURIComponent(cycleId)}`}>{t("Ir a Ciclos 360° de equipo")}</a></p>;
}
