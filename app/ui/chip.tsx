'use client';
/*
 * Chip · rediseño fase 3. A pill that is on or off: filters, a pick among a few short options, a person in a list.
 * Built on React Aria's ToggleButton, so the pressed state is announced and keyboard focus is visible.
 * For one choice among many where the choice is a form value, prefer RadioGroup (variant="scale" or "cards").
 */
import type { ReactNode } from 'react';
import { ToggleButton } from 'react-aria-components';

export function Chip({ children, isSelected, onChange, isDisabled, className, title }: {
  children: ReactNode; isSelected?: boolean; onChange?: (selected: boolean) => void; isDisabled?: boolean; className?: string; title?: string;
}) {
  return <ToggleButton isSelected={isSelected} onChange={onChange} isDisabled={isDisabled} className={['gui-chip', className].filter(Boolean).join(' ')} {...(title ? { 'aria-description': title } : {})}>
    {children}
  </ToggleButton>;
}
