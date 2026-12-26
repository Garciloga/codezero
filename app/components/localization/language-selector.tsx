'use client';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { LANGUAGE_NAMES } from '../../../lib/localization/shared';
import { isLocaleBeta, RELEASED_LOCALES } from '../../../lib/localization/release-policy';
import { useLanguage } from './provider';
const copy = {
  es: { label: 'Idioma', saving: 'Guardando idioma…', error: 'No pudimos guardar el idioma. Inténtalo de nuevo.', beta: 'Idioma principal' },
  en: { label: 'Language', saving: 'Saving language…', error: 'We could not save your language. Please try again.', beta: 'Translation beta' },
  pt: { label: 'Idioma', saving: 'Salvando idioma…', error: 'Não foi possível salvar o idioma. Tente novamente.', beta: 'Português (Brasil)' },
  fr: { label: 'Langue', saving: 'Enregistrement de la langue…', error: 'Impossible d’enregistrer la langue. Réessayez.', beta: 'Version française' },
};
export default function LanguageSelector({id="codezero-language"}:{id?:string}={}) {
  const { locale } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <div className="language-selector" translate="no">
    <label htmlFor={id}>{copy[locale].label}</label>
    <select id={id} value={locale} disabled={busy || pending} onChange={async event => {
      const next = event.target.value;
      setBusy(true); setError(false);
      try {
        const response = await fetch('/api/locale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ locale: next }) });
        if (!response.ok) throw new Error('locale-save-failed');
        startTransition(() => router.refresh());
      } catch { setError(true); } finally { setBusy(false); }
    }}>{RELEASED_LOCALES.map(value => <option key={value} value={value} lang={value}>{LANGUAGE_NAMES[value]}{isLocaleBeta(value)?' (beta)':''}</option>)}</select>
    {isLocaleBeta(locale)&&<small className="language-review-state">{copy[locale].beta}</small>}
    <span role="status" aria-live="polite">{error ? copy[locale].error : busy || pending ? copy[locale].saving : ''}</span>
  </div>;
}
