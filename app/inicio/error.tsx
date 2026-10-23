'use client';
import {useLanguage} from '../components/localization/provider';
import StateMessage from '../components/state-message';
export default function ErrorView({reset}:{reset:()=>void}){
  const {t}=useLanguage();
  return <main className="wrap"><StateMessage kind="error" headingLevel={1} title={t('No pudimos cargar tu inicio')} detail={t('Error de lectura. Tu progreso no se ha modificado.')}>
    <button className="btn" type="button" onClick={()=>reset()}>{t('Volver a intentar')}</button>
  </StateMessage></main>;
}
