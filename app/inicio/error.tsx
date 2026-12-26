'use client';
import {useLanguage} from '../components/localization/provider';
import StateMessage from '../components/state-message';
import { Button } from "../ui";
export default function ErrorView({reset}:{reset:()=>void}){
  const {t}=useLanguage();
  return <main className="wrap"><StateMessage kind="error" headingLevel={1} title={t('No pudimos cargar tu inicio')} detail={t('Error de lectura. Tu progreso no se ha modificado.')}>
    <Button onClick={()=>reset()}>{t('Volver a intentar')}</Button>
  </StateMessage></main>;
}
