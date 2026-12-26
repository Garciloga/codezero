'use client';
/*
 * Lists · rediseño fase 1. Select (own box, never the browser list), ComboBox with search and
 * MultiSelect with removable chips. On phones the list opens as a bottom sheet within thumb reach.
 */
import { useEffect, useState, type Key, type ReactNode } from 'react';
import { Select as AriaSelect, SelectValue, Button as AriaButton, Popover, ListBox, ListBoxItem, ComboBox as AriaComboBox, Input, Text } from 'react-aria-components';
import { useLanguage } from '../components/localization/provider';
import { FieldLabel, FieldMessages, type FieldBaseProps } from './fields';
import { IconCheck, IconChevronDown, IconClose, IconSearch } from './icons';

export type Option = { id: string; label: string; description?: string; disabled?: boolean };

/** True on phone widths: lists, dates and filters open as a bottom sheet. */
export function useSheet(query = '(max-width: 640px)') {
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setSheet(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return sheet;
}
/** Dropdown on wide screens. On phones the same Popover (wired to its trigger) is only an invisible
 *  anchor: react-aria keeps writing top/left on it, so the sheet itself is a fixed child at the bottom. */
export function OverlayPanel({ sheet, children, className, placement = 'bottom start' }: { sheet: boolean; children: ReactNode; className?: string; placement?: 'bottom start' | 'bottom end' }) {
  if (sheet) return <Popover placement="bottom" offset={0} shouldFlip={false} className="gui-sheet-anchor">
    <div className={['gui-popover', 'gui-popover--sheet', className].filter(Boolean).join(' ')}><div className="gui-sheet-grab" aria-hidden="true" />{children}</div>
  </Popover>;
  return <Popover placement={placement} offset={6} className={['gui-popover', className].filter(Boolean).join(' ')}>{children}</Popover>;
}

function OptionRow({ option }: { option: Option }) {
  return <ListBoxItem id={option.id} textValue={option.label} isDisabled={option.disabled} className="gui-option">
    {({ isSelected }) => <>
      <span>{option.label}</span>
      {option.description ? <span className="gui-option-desc">{option.description}</span> : isSelected ? <IconCheck /> : null}
    </>}
  </ListBoxItem>;
}

/** React Aria keys cannot be empty: «sin valor» options travel internally under this key and post as "". */
const EMPTY_KEY = '__gui_empty__';
const toKey = (id: string | null | undefined) => id === '' ? EMPTY_KEY : id;
const fromKey = (key: Key) => String(key) === EMPTY_KEY ? '' : String(key);

export function Select({ label, hint, error, mark, className, options, placeholder, value, defaultValue, onChange, isDisabled, name, labelHidden }: FieldBaseProps & {
  options: Option[]; placeholder?: string; value?: string | null; defaultValue?: string; onChange?: (id: string) => void; isDisabled?: boolean;
  /** Posts the chosen id with a plain hidden input, so server forms receive exactly the same value as a native select. */
  name?: string; labelHidden?: boolean;
}) {
  const { t } = useLanguage();
  const sheet = useSheet();
  // A required native <select> never accepts "": the empty option becomes the prompt and the form waits for a real choice.
  const required = mark === 'required' && !!name;
  const prompt = required ? options.find(option => option.id === '')?.label : undefined;
  const choices = required ? options.filter(option => option.id !== '') : options;
  const [missing, setMissing] = useState(false);
  // Like a native <select> inside a form: with a name and no default, the first option is chosen.
  const [own, setOwn] = useState<string | null>(() => {
    const initial = defaultValue ?? (name ? options.find(option => !option.disabled)?.id ?? null : null);
    return required && initial === '' ? null : initial;
  });
  const current = value !== undefined ? (required && value === '' ? null : value) : own;
  const items = choices.map(option => ({ ...option, id: toKey(option.id) as string }));
  return <AriaSelect selectedKey={toKey(current) ?? null} onSelectionChange={key => { if (key === null) return; const id = fromKey(key); setOwn(id); setMissing(false); onChange?.(id); }} isDisabled={isDisabled} isInvalid={!!error || missing}
    isRequired={mark === 'required'} placeholder={placeholder ?? prompt ?? t('Selecciona una opción')} aria-label={labelHidden && typeof label === 'string' ? label : undefined} className={['gui-field', className].filter(Boolean).join(' ')}>
    {labelHidden ? null : <FieldLabel label={label} mark={mark} />}
    <AriaButton className="gui-box gui-trigger"><SelectValue className="gui-trigger-value" /><IconChevronDown /></AriaButton>
    <FieldMessages hint={hint} error={error ?? (missing ? t('Elige una opción.') : undefined)} />
    <OverlayPanel sheet={sheet}><ListBox className="gui-listbox" items={items}>{option => <OptionRow option={option} />}</ListBox></OverlayPanel>
    {name && (required
      ? <input className="gui-file-field" tabIndex={-1} aria-hidden="true" name={name} value={current ?? ''} required disabled={isDisabled} onChange={() => {}}
          onInvalid={event => { event.preventDefault(); setMissing(true); }} />
      : <input type="hidden" name={name} value={current ?? ''} disabled={isDisabled} />)}
  </AriaSelect>;
}

export function ComboBox({ label, hint, error, mark, className, options, placeholder, value, onChange, onInputChange, emptyText, isDisabled }: FieldBaseProps & {
  options: Option[]; placeholder?: string; value?: string | null; onChange?: (id: string | null) => void; onInputChange?: (text: string) => void; emptyText?: string; isDisabled?: boolean;
}) {
  const { t } = useLanguage();
  const sheet = useSheet();
  return <AriaComboBox defaultItems={options} selectedKey={value} onSelectionChange={key => onChange?.(key === null ? null : String(key))} onInputChange={onInputChange}
    isDisabled={isDisabled} isInvalid={!!error} isRequired={mark === 'required'} menuTrigger="focus" className={['gui-field', className].filter(Boolean).join(' ')}>
    <FieldLabel label={label} mark={mark} />
    <div className="gui-box"><IconSearch /><Input className="gui-input" placeholder={placeholder} /><AriaButton className="gui-icon-btn" aria-label={t('Ver opciones')}><IconChevronDown /></AriaButton></div>
    <FieldMessages hint={hint} error={error} />
    <OverlayPanel sheet={sheet}>
      <ListBox className="gui-listbox" renderEmptyState={() => <p className="gui-empty">{emptyText ?? t('Sin resultados')}</p>}>{(option: Option) => <OptionRow option={option} />}</ListBox>
    </OverlayPanel>
  </AriaComboBox>;
}

/** Several choices from a searchable list; each choice becomes a removable chip under the field. */
export function MultiSelect({ label, hint, error, mark, className, options, placeholder, value, defaultValue, name, onChange }: FieldBaseProps & {
  options: Option[]; placeholder?: string; value?: string[]; defaultValue?: string[]; /** Inside a form: one hidden input per choice, like a native multiple select. */ name?: string; onChange?: (ids: string[]) => void;
}) {
  const { t } = useLanguage();
  const sheet = useSheet();
  const [own, setOwn] = useState<string[]>(defaultValue ?? []);
  const [text, setText] = useState('');
  const selected = value ?? own;
  const set = (next: string[]) => { setOwn(next); onChange?.(next); };
  const pick = (key: Key | null) => { if (key === null) return; const id = String(key); if (!selected.includes(id)) set([...selected, id]); setText(''); };
  const available = options.filter(option => !selected.includes(option.id) && option.label.toLowerCase().includes(text.toLowerCase()));
  return <div className={['gui-multi', className].filter(Boolean).join(' ')}>
    <AriaComboBox items={available} inputValue={text} onInputChange={setText} selectedKey={null} onSelectionChange={pick} menuTrigger="focus" isInvalid={!!error} className="gui-field">
      <FieldLabel label={label} mark={mark} />
      <div className="gui-box"><IconSearch /><Input className="gui-input" placeholder={placeholder} /></div>
      {error ? <FieldMessages error={error} /> : hint ? <Text slot="description" className="gui-hint">{hint}</Text> : null}
      <OverlayPanel sheet={sheet}>
        <ListBox className="gui-listbox" renderEmptyState={() => <p className="gui-empty">{t('Sin resultados')}</p>}>{(option: Option) => <OptionRow option={option} />}</ListBox>
      </OverlayPanel>
    </AriaComboBox>
    {name && selected.map(id => <input key={id} type="hidden" name={name} value={id} />)}
    {selected.length > 0 && <div className="gui-chips" role="list" aria-label={typeof label === 'string' ? label : undefined}>
      {selected.map(id => { const option = options.find(o => o.id === id); if (!option) return null; return <span key={id} className="gui-chip" role="listitem">{option.label}
        <button type="button" aria-label={`${t('Quitar')} ${option.label}`} onClick={() => set(selected.filter(x => x !== id))}><IconClose width={14} height={14} /></button></span>; })}
    </div>}
  </div>;
}
