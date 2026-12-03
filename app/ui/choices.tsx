'use client';
/*
 * Choices · rediseño fase 1. Checkbox (with indeterminate), RadioGroup, Switch for settings that apply
 * at once, and Segmented for 2–4 short options. Brand colours and a 44 px touch area on every control.
 */
import type { ReactNode } from 'react';
import { Checkbox as AriaCheckbox, RadioGroup as AriaRadioGroup, Radio as AriaRadio, Switch as AriaSwitch, ToggleButtonGroup, ToggleButton, Label, Text, FieldError, type Key } from 'react-aria-components';
import { IconAlert, IconCheck, IconMinus } from './icons';

export function Checkbox({ id, children, isSelected, defaultSelected, isIndeterminate, onChange, isDisabled, isInvalid, isRequired, name, value, className }: {
  /** Native form validation: the browser will not submit until it is checked (consents). */
  isRequired?: boolean;
  id?: string; children: ReactNode; isSelected?: boolean; defaultSelected?: boolean; isIndeterminate?: boolean; onChange?: (selected: boolean) => void;
  isDisabled?: boolean; isInvalid?: boolean; name?: string; value?: string; className?: string;
}) {
  return <AriaCheckbox id={id} isRequired={isRequired} validationBehavior="native" isSelected={isSelected} defaultSelected={defaultSelected} isIndeterminate={isIndeterminate} onChange={onChange} isDisabled={isDisabled} isInvalid={isInvalid}
    name={name} value={value} className={['gui-check', className].filter(Boolean).join(' ')}>
    {({ isIndeterminate: mid }) => <><span className="gui-check-box" aria-hidden="true">{mid ? <IconMinus strokeWidth={3} /> : <IconCheck strokeWidth={3} />}</span><span>{children}</span></>}
  </AriaCheckbox>;
}

export type RadioOption = { id: string; label: ReactNode; isDisabled?: boolean };
export function RadioGroup({ label, hint, error, options, value, defaultValue, onChange, orientation = 'vertical', variant = 'list', name, isDisabled, isRequired, labelHidden, className }: {
  label: ReactNode; labelHidden?: boolean; hint?: ReactNode; error?: ReactNode; options: RadioOption[]; value?: string; defaultValue?: string; onChange?: (id: string) => void;
  orientation?: 'vertical' | 'horizontal';
  /** list: dots in a column · cards: each option is a selectable card (title + detail) · scale: a row of short values such as 1–5. */
  variant?: 'list' | 'cards' | 'scale';
  name?: string; isDisabled?: boolean; isRequired?: boolean; className?: string;
}) {
  return <AriaRadioGroup value={value} defaultValue={defaultValue} onChange={onChange} orientation={orientation} name={name} isDisabled={isDisabled} isRequired={isRequired} validationBehavior="native" isInvalid={!!error} aria-label={labelHidden && typeof label === 'string' ? label : undefined}
    className={['gui-field', className].filter(Boolean).join(' ')}>
    {labelHidden ? null : <Label className="gui-label">{label}</Label>}
    <div className={['gui-radio-group', orientation === 'horizontal' && variant === 'list' ? 'gui-radio-group--row' : '', variant !== 'list' ? `gui-radio-group--${variant}` : ''].filter(Boolean).join(' ')}>
      {options.map(option => <AriaRadio key={option.id} value={option.id} isDisabled={option.isDisabled} className="gui-radio"><span className="gui-radio-dot" aria-hidden="true" /><span>{option.label}</span></AriaRadio>)}
    </div>
    {error ? <FieldError className="gui-error"><IconAlert />{error}</FieldError> : hint ? <Text slot="description" className="gui-hint">{hint}</Text> : null}
  </AriaRadioGroup>;
}

/** On/off for a setting that applies immediately. For something sent with a form, use a Checkbox. */
export function Switch({ children, isSelected, defaultSelected, onChange, isDisabled, name, className }: {
  children: ReactNode; isSelected?: boolean; defaultSelected?: boolean; onChange?: (selected: boolean) => void; isDisabled?: boolean; name?: string; className?: string;
}) {
  return <AriaSwitch isSelected={isSelected} defaultSelected={defaultSelected} onChange={onChange} isDisabled={isDisabled} name={name} className={['gui-switch', className].filter(Boolean).join(' ')}>
    <span>{children}</span><span className="gui-switch-track" aria-hidden="true"><span className="gui-switch-thumb" /></span>
  </AriaSwitch>;
}

export function Segmented({ label, options, value, defaultValue, onChange, className }: {
  label: string; options: { id: string; label: ReactNode }[]; value?: string; defaultValue?: string; onChange?: (id: string) => void; className?: string;
}) {
  return <ToggleButtonGroup aria-label={label} selectionMode="single" disallowEmptySelection
    selectedKeys={value ? [value] : undefined} defaultSelectedKeys={defaultValue ? [defaultValue] : undefined}
    onSelectionChange={(keys: Set<Key>) => { const first = [...keys][0]; if (first !== undefined) onChange?.(String(first)); }}
    className={['gui-segmented', className].filter(Boolean).join(' ')}>
    {options.map(option => <ToggleButton key={option.id} id={option.id} className="gui-segment-btn">{option.label}</ToggleButton>)}
  </ToggleButtonGroup>;
}
