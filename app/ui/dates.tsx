'use client';
/*
 * Dates and times · rediseño fase 1. Own calendar (never the system picker), weeks starting on Monday,
 * dd/mm/aaaa, and 12-hour time with a. m./p. m. (owner decision, 26 nov 2026). Bottom sheet on phones.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  DatePicker as AriaDatePicker, DateRangePicker as AriaDateRangePicker, TimeField as AriaTimeField, DateInput, DateSegment, Group, Button as AriaButton,
  Dialog, Calendar, RangeCalendar, CalendarGrid, CalendarGridHeader, CalendarHeaderCell, CalendarGridBody, CalendarCell, Heading, I18nProvider,
  type DateValue, type TimeValue,
} from 'react-aria-components';
import { parseDate, parseDateTime, parseTime } from '@internationalized/date';
import { useLanguage } from '../components/localization/provider';
import { FieldLabel, FieldMessages, type FieldBaseProps } from './fields';
import { OverlayPanel, useSheet } from './select';
import { IconCalendar, IconChevronLeft, IconChevronRight, IconClock } from './icons';

type RangeValue<T> = { start: T; end: T };
const LOCALES = { es: 'es-MX', en: 'en-US', pt: 'pt-BR', fr: 'fr-FR' } as const;
/** Time segments are formatted by the browser's ICU (a. m./p. m. spacing differs from the server's), so they render after mount. */
function useMounted() { const [mounted, setMounted] = useState(false); useEffect(() => setMounted(true), []); return mounted; }
function useDateLocale() { const { locale } = useLanguage(); return LOCALES[locale as keyof typeof LOCALES] ?? 'es-MX'; }

function CalendarChrome() {
  const { t } = useLanguage();
  return <header className="gui-cal-head">
    <AriaButton slot="previous" className="gui-cal-nav" aria-label={t('Mes anterior')}><IconChevronLeft width={16} height={16} /></AriaButton>
    <Heading className="gui-cal-heading" />
    <AriaButton slot="next" className="gui-cal-nav" aria-label={t('Mes siguiente')}><IconChevronRight width={16} height={16} /></AriaButton>
  </header>;
}
function Grid() {
  return <CalendarGrid className="gui-cal-grid" weekdayStyle="narrow">
    <CalendarGridHeader>{day => <CalendarHeaderCell>{day}</CalendarHeaderCell>}</CalendarGridHeader>
    <CalendarGridBody>{date => <CalendarCell date={date} className="gui-cell" />}</CalendarGridBody>
  </CalendarGrid>;
}
function Segments() {
  return <DateInput className="gui-dateinput">{segment => <DateSegment segment={segment} className="gui-segment" />}</DateInput>;
}

type DateCommon = FieldBaseProps & { isDisabled?: boolean; isRequired?: boolean; minValue?: DateValue; maxValue?: DateValue; isDateUnavailable?: (date: DateValue) => boolean; name?: string };

const parseDay = (text: string, withTime?: boolean): DateValue | null => { try { return text ? (withTime ? parseDateTime(text) : parseDate(text.slice(0, 10))) : null; } catch { return null; } };

export function DatePicker({ label, hint, error, mark, className, value, defaultValue, onChange, withTime, name, labelHidden, valueText, onTextChange, ...rest }: DateCommon & {
  value?: DateValue | null;
  /** A DateValue, or plain text from the server: «2026-11-26» (or «2026-11-26T09:00» with withTime). */
  defaultValue?: DateValue | string; onChange?: (value: DateValue | null) => void;
  /** Adds hour and minute (12 h, a. m./p. m.) to the same field: use with CalendarDateTime values. */
  withTime?: boolean; labelHidden?: boolean;
  /** Controlled with plain text, like a native date input: «2026-11-26» (or «2026-11-26T09:00» with withTime). */
  valueText?: string; onTextChange?: (text: string) => void;
}) {
  const locale = useDateLocale();
  const sheet = useSheet();
  const mounted = useMounted();
  const [own, setOwn] = useState<DateValue | null>(() => typeof defaultValue === 'string' ? parseDay(defaultValue, withTime) : defaultValue ?? null);
  const current = valueText !== undefined ? parseDay(valueText, withTime) : value !== undefined ? value : own;
  const posted = current ? (withTime ? current.toString().slice(0, 16) : current.toString().slice(0, 10)) : '';
  const [missing, setMissing] = useState(false);
  const { t } = useLanguage();
  // Required dates: the posted value lives in a real (visually hidden) field so the browser blocks an empty submit.
  const hidden = name ? (rest.isRequired
    ? <input className="gui-file-field" tabIndex={-1} aria-hidden="true" name={name} value={posted} required disabled={rest.isDisabled} onChange={() => {}}
        onInvalid={event => { event.preventDefault(); setMissing(true); }} />
    : <input type="hidden" name={name} value={posted} disabled={rest.isDisabled} />) : null;
  if (withTime && !mounted) return <div className={['gui-field', className].filter(Boolean).join(' ')}><span className="gui-label">{label}</span><div className="gui-box" aria-hidden="true"><IconCalendar /></div>{hidden}</div>;
  return <I18nProvider locale={locale}><AriaDatePicker shouldForceLeadingZeros validationBehavior="native" {...rest} granularity={withTime ? 'minute' : undefined} hourCycle={withTime ? 12 : undefined} value={current} onChange={next => { setOwn(next); setMissing(false); onChange?.(next); onTextChange?.(next ? (withTime ? next.toString().slice(0, 16) : next.toString().slice(0, 10)) : ''); }} isInvalid={!!error || missing} isRequired={mark === 'required'} aria-label={labelHidden && typeof label === 'string' ? label : undefined} className={['gui-field', className].filter(Boolean).join(' ')}>
    {labelHidden ? null : <FieldLabel label={label} mark={mark} />}
    <Group className="gui-box"><IconCalendar /><Segments /><AriaButton className="gui-icon-btn" aria-label={label as string}><IconCalendar /></AriaButton></Group>
    <FieldMessages hint={hint} error={error ?? (missing ? t('Elige una fecha.') : undefined)} />
    <OverlayPanel sheet={sheet}><Dialog className="gui-dialog"><Calendar firstDayOfWeek="mon" className="gui-calendar gui-calendar--single"><CalendarChrome /><Grid /></Calendar></Dialog></OverlayPanel>
    {hidden}
  </AriaDatePicker></I18nProvider>;
}

export function DateRangePicker({ label, hint, error, mark, className, value, defaultValue, onChange, ...rest }: DateCommon & {
  value?: RangeValue<DateValue> | null; defaultValue?: RangeValue<DateValue>; onChange?: (value: RangeValue<DateValue> | null) => void;
}) {
  const locale = useDateLocale();
  const sheet = useSheet();
  return <I18nProvider locale={locale}><AriaDateRangePicker shouldForceLeadingZeros {...rest} value={value} defaultValue={defaultValue} onChange={onChange} isInvalid={!!error} isRequired={mark === 'required'} className={['gui-field', className].filter(Boolean).join(' ')}>
    <FieldLabel label={label} mark={mark} />
    <Group className="gui-box"><IconCalendar />
      <DateInput slot="start" className="gui-dateinput gui-dateinput--part">{segment => <DateSegment segment={segment} className="gui-segment" />}</DateInput>
      <span aria-hidden="true" className="gui-range-dash">–</span>
      <DateInput slot="end" className="gui-dateinput gui-dateinput--part">{segment => <DateSegment segment={segment} className="gui-segment" />}</DateInput>
      <AriaButton className="gui-icon-btn" aria-label={label as string}><IconCalendar /></AriaButton>
    </Group>
    <FieldMessages hint={hint} error={error} />
    <OverlayPanel sheet={sheet}><Dialog className="gui-dialog"><RangeCalendar firstDayOfWeek="mon" className="gui-calendar"><CalendarChrome /><Grid /></RangeCalendar></Dialog></OverlayPanel>
  </AriaDateRangePicker></I18nProvider>;
}

/** Time in 12-hour format with a. m./p. m. everywhere on the platform. */
export function TimeField({ label, hint, error, mark, className, value, defaultValue, onChange, isDisabled, name, minuteStep, labelHidden }: FieldBaseProps & {
  value?: TimeValue | null;
  /** A TimeValue, or plain text from the server: «09:00». */
  defaultValue?: TimeValue | string; onChange?: (value: TimeValue | null) => void; isDisabled?: boolean;
  /** Posts «HH:MM» (24 h) in a hidden input: what the server already validates, while the person sees 12 h. */
  name?: string; minuteStep?: number; end?: ReactNode; labelHidden?: boolean;
}) {
  const locale = useDateLocale();
  const mounted = useMounted();
  const [own, setOwn] = useState<TimeValue | null>(() => { if (typeof defaultValue !== 'string') return defaultValue ?? null; try { return defaultValue ? parseTime(defaultValue) : null; } catch { return null; } });
  const current = value !== undefined ? value : own;
  const hidden = name ? <input type="hidden" name={name} value={current ? current.toString().slice(0, 5) : ''} disabled={isDisabled} /> : null;
  if (!mounted) return <div className={['gui-field', className].filter(Boolean).join(' ')}>{labelHidden ? null : <span className="gui-label">{label}</span>}<div className="gui-box" aria-hidden="true"><IconClock /></div>{hidden}</div>;
  return <I18nProvider locale={locale}><AriaTimeField value={current} onChange={next => { setOwn(next); onChange?.(next); }} isDisabled={isDisabled} hourCycle={12}
    isInvalid={!!error} isRequired={mark === 'required'} aria-label={labelHidden && typeof label === 'string' ? label : undefined} className={['gui-field', className].filter(Boolean).join(' ')} data-minute-step={minuteStep}>
    {labelHidden ? null : <FieldLabel label={label} mark={mark} />}
    <div className="gui-box"><IconClock /><Segments /></div>
    <FieldMessages hint={hint} error={error} />
    {hidden}
  </AriaTimeField></I18nProvider>;
}
