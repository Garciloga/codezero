'use client';
/*
 * Text fields · rediseño fase 1. Every field has the same anatomy:
 * visible label, optional/required mark, box, hint, error that says how to fix it, counter.
 * Built on React Aria, so labels, hints and errors are wired for screen readers.
 */
import { useState, type ReactNode } from 'react';
import { TextField as AriaTextField, SearchField as AriaSearchField, Label, Input, TextArea as AriaTextArea, Text, FieldError, type TextFieldProps as AriaTextFieldProps } from 'react-aria-components';
import { useLanguage } from '../components/localization/provider';
import { IconAlert, IconClose, IconEye, IconEyeOff, IconSearch } from './icons';

export type FieldBaseProps = {
  label: ReactNode;
  hint?: ReactNode;
  /** Message that says how to fix the value; shows the field as invalid. */
  error?: ReactNode;
  /** Mark shown beside the label: use the one that is the minority in the form. */
  mark?: 'optional' | 'required';
  className?: string;
};

export function FieldLabel({ label, mark, end }: { label: ReactNode; mark?: FieldBaseProps['mark']; end?: ReactNode }) {
  const { t } = useLanguage();
  return <Label className="gui-label"><span>{label}{mark === 'required' && <span className="gui-required" aria-hidden="true">*</span>}</span>
    {(mark === 'optional' || end) && <span className="gui-label-note">{end ?? t('Opcional')}</span>}</Label>;
}

export function FieldMessages({ hint, error }: { hint?: ReactNode; error?: ReactNode }) {
  return <>{error
    ? <FieldError className="gui-error"><IconAlert />{error}</FieldError>
    : hint ? <Text slot="description" className="gui-hint">{hint}</Text> : null}</>;
}

type InputMode = 'text' | 'email' | 'tel' | 'url' | 'numeric' | 'decimal' | 'search' | 'none';
export type TextFieldProps = FieldBaseProps & Omit<AriaTextFieldProps, 'className' | 'children' | 'isInvalid'> & {
  placeholder?: string;
  icon?: ReactNode;
  /** Fixed text before the value, e.g. «$ MXN» or «+52». */
  prefix?: ReactNode;
  end?: ReactNode;
  inputMode?: InputMode;
  compact?: boolean;
  /** Keeps the label for screen readers only (dense tables). */
  labelHidden?: boolean;
};

export function TextField({ label, hint, error, mark, className, placeholder, icon, prefix, end, inputMode, compact, labelHidden, ...rest }: TextFieldProps) {
  return <AriaTextField {...rest} isRequired={rest.isRequired ?? mark === 'required'} isInvalid={!!error} aria-label={labelHidden && typeof label === 'string' ? label : rest['aria-label']} className={['gui-field', className].filter(Boolean).join(' ')}>
    {labelHidden ? null : <FieldLabel label={label} mark={mark} />}
    <div className={compact ? 'gui-box gui-box--compact' : 'gui-box'}>
      {icon}{prefix && <span className="gui-prefix">{prefix}</span>}
      <Input className="gui-input" placeholder={placeholder} inputMode={inputMode} />
      {end && <span className="gui-end">{end}</span>}
    </div>
    <FieldMessages hint={hint} error={error} />
  </AriaTextField>;
}

export type PasswordRule = { label: string; test: (value: string) => boolean };
export function PasswordField({ rules, ...props }: Omit<TextFieldProps, 'type' | 'end'> & { rules?: PasswordRule[] }) {
  const { t } = useLanguage();
  const [visible, setVisible] = useState(false);
  const [value, setValue] = useState(String(props.defaultValue ?? ''));
  const current = props.value ?? value;
  return <AriaTextField {...props} type={visible ? 'text' : 'password'} value={current} onChange={next => { setValue(next); props.onChange?.(next); }}
    isRequired={props.isRequired ?? props.mark === 'required'} isInvalid={!!props.error} className={['gui-field', props.className].filter(Boolean).join(' ')}>
    <FieldLabel label={props.label} mark={props.mark} />
    <div className="gui-box">
      <Input className="gui-input" placeholder={props.placeholder} autoComplete={props.autoComplete ?? 'current-password'} />
      <span className="gui-end"><button type="button" className="gui-icon-btn" aria-pressed={visible} aria-label={visible ? t('Ocultar contraseña') : t('Mostrar contraseña')} onClick={() => setVisible(v => !v)}>{visible ? <IconEyeOff /> : <IconEye />}</button></span>
    </div>
    {rules?.length && !props.error
      ? <ul className="gui-rules" aria-live="polite">{rules.map(rule => { const met = rule.test(current); return <li key={rule.label} data-met={met}>{met ? '✓' : '○'} {t(rule.label)}</li>; })}</ul>
      : <FieldMessages hint={props.hint} error={props.error} />}
  </AriaTextField>;
}

export function SearchField({ label, hint, placeholder, shortcut, className, value, defaultValue, onChange, onSubmit, labelHidden }: {
  label: string; hint?: ReactNode; placeholder?: string; shortcut?: string; className?: string; labelHidden?: boolean;
  value?: string; defaultValue?: string; onChange?: (value: string) => void; onSubmit?: (value: string) => void;
}) {
  const { t } = useLanguage();
  return <AriaSearchField value={value} defaultValue={defaultValue} onChange={onChange} onSubmit={onSubmit} className={['gui-field', className].filter(Boolean).join(' ')} aria-label={labelHidden ? label : undefined}>
    {({ isEmpty, state }) => <>
      {!labelHidden && <Label className="gui-label">{label}</Label>}
      <div className="gui-box">
        <IconSearch />
        <Input className="gui-input" placeholder={placeholder} />
        <span className="gui-end">
          {!isEmpty && <button type="button" className="gui-icon-btn" aria-label={t('Borrar búsqueda')} onClick={() => state.setValue('')}><IconClose /></button>}
          {isEmpty && shortcut && <span className="gui-kbd" aria-hidden="true">{shortcut}</span>}
        </span>
      </div>
      {hint && <Text slot="description" className="gui-hint">{hint}</Text>}
    </>}
  </AriaSearchField>;
}

export function TextArea({ label, hint, error, mark, className, placeholder, maxLength, rows = 3, ...rest }: FieldBaseProps & Omit<AriaTextFieldProps, 'className' | 'children' | 'isInvalid'> & { placeholder?: string; rows?: number }) {
  const [value, setValue] = useState(String(rest.defaultValue ?? ''));
  const current = rest.value ?? value;
  return <AriaTextField {...rest} value={current} onChange={next => { setValue(next); rest.onChange?.(next); }} maxLength={maxLength}
    isRequired={rest.isRequired ?? mark === 'required'} isInvalid={!!error} className={['gui-field', className].filter(Boolean).join(' ')}>
    <FieldLabel label={label} mark={maxLength ? undefined : mark} end={maxLength ? <span className="gui-counter" data-over={current.length >= maxLength}>{current.length} / {maxLength}</span> : undefined} />
    <div className="gui-box gui-box--area"><AriaTextArea className="gui-input gui-textarea" placeholder={placeholder} rows={rows} /></div>
    <FieldMessages hint={hint} error={error} />
  </AriaTextField>;
}
