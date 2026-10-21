'use client';
import {useLanguage} from '../components/localization/provider';
export default function ErrorView({reset}:{reset:()=>void}){const {t}=useLanguage();return <main className="wrap"><h1>{t('No pudimos cargar tu inicio')}</h1><p role="alert">{t('Error de lectura. Tu progreso no se ha modificado.')}</p><button className="btn" onClick={()=>reset()}>{t('Volver a intentar')}</button></main>;}
