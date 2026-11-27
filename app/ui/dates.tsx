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

type DateCommon = FieldBaseProps & { isDisabled?: boolean; minValue?: DateValue; maxValue?: DateValue; isDateUnavailable?: (date: DateValue) => boolean; name?: string };

export function DatePicker({ label, hint, error, mark, className, value, defaultValue, onChange, withTime, ...rest }: DateCommon & {
  value?: DateValue | null; defaultValue?: DateValue; onChange?: (value: DateValue | null) => void;
  /** Adds hour and minute (12 h, a. m./p. m.) to the same field: use with CalendarDateTime values. */
  withTime?: boolean;
}) {
  const locale = useDateLocale();
  const sheet = useSheet();
  const mounted = useMounted();
  if (withTime && !mounted) return <div className={['gui-field', className].filter(Boolean).join(' ')}><span className="gui-label">{label}</span><div className="gui-box" aria-hidden="true"><IconCalendar /></div></div>;
  return <I18nProvider locale={locale}><AriaDatePicker shouldForceLeadingZeros {...rest} granularity={withTime ? 'minute' : undefined} hourCycle={withTime ? 12 : undefined} value={value} defaultValue={defaultValue} onChange={onChange} isInvalid={!!error} isRequired={mark === 'required'} className={['gui-field', className].filter(Boolean).join(' ')}>
    <FieldLabel label={label} mark={mark} />
    <Group className="gui-box"><IconCalendar /><Segments /><AriaButton className="gui-icon-btn" aria-label={label as string}><IconCalendar /></AriaButton></Group>
    <FieldMessages hint={hint} error={error} />
    <OverlayPanel sheet={sheet}><Dialog className="gui-dialog"><Calendar firstDayOfWeek="mon" className="gui-calendar gui-calendar--single"><CalendarChrome /><Grid /></Calendar></Dialog></OverlayPanel>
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
export function TimeField({ label, hint, error, mark, className, value, defaultValue, onChange, isDisabled, name, minuteStep }: FieldBaseProps & {
  value?: TimeValue | null; defaultValue?: TimeValue; onChange?: (value: TimeValue | null) => void; isDisabled?: boolean; name?: string; minuteStep?: number; end?: ReactNode;
}) {
  const locale = useDateLocale();
  const mounted = useMounted();
  if (!mounted) return <div className={['gui-field', className].filter(Boolean).join(' ')}><span className="gui-label">{label}</span><div className="gui-box" aria-hidden="true"><IconClock /></div></div>;
  return <I18nProvider locale={locale}><AriaTimeField value={value} defaultValue={defaultValue} onChange={onChange} isDisabled={isDisabled} name={name} hourCycle={12}
    isInvalid={!!error} isRequired={mark === 'required'} className={['gui-field', className].filter(Boolean).join(' ')} data-minute-step={minuteStep}>
    <FieldLabel label={label} mark={mark} />
    <div className="gui-box"><IconClock /><Segments /></div>
    <FieldMessages hint={hint} error={error} />
  </AriaTimeField></I18nProvider>;
}
