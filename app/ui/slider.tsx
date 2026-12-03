'use client';
/*
 * Slider · rediseño fase 3. A single value on a range (confidence, hours, radius, a day in a trend).
 * The current value is always visible next to the label; keyboard arrows move by `step`.
 * With `name`, a hidden input posts the value, so plain server forms receive the same number.
 */
import type { ReactNode } from 'react';
import { Slider as AriaSlider, SliderTrack, SliderThumb, SliderOutput, Label } from 'react-aria-components';

export function Slider({ label, value, defaultValue, onChange, minValue = 0, maxValue = 100, step = 1, formatValue, name, isDisabled, labelHidden, hint, className, id }: {
  label: ReactNode; value?: number; defaultValue?: number; onChange?: (value: number) => void;
  minValue?: number; maxValue?: number; step?: number;
  /** Text shown for the value, e.g. v => `${v} %`. */
  formatValue?: (value: number) => ReactNode;
  name?: string; isDisabled?: boolean; labelHidden?: boolean; hint?: ReactNode; className?: string; id?: string;
}) {
  return <AriaSlider id={id} value={value} defaultValue={defaultValue} onChange={v => onChange?.(v as number)} minValue={minValue} maxValue={maxValue} step={step} isDisabled={isDisabled}
    aria-label={labelHidden && typeof label === 'string' ? label : undefined} className={['gui-field gui-slider', className].filter(Boolean).join(' ')}>
    {({ state }) => <>
      <div className="gui-slider-head">
        {labelHidden ? <span /> : <Label className="gui-label">{label}</Label>}
        <SliderOutput className="gui-slider-value">{() => formatValue ? formatValue(state.values[0]) : state.values[0]}</SliderOutput>
      </div>
      <SliderTrack className="gui-slider-track">
        {({ state: track }) => <>
          <span className="gui-slider-fill" style={{ width: `${track.getThumbPercent(0) * 100}%` }} />
          <SliderThumb className="gui-slider-thumb" name={name} />
        </>}
      </SliderTrack>
      {hint ? <span className="gui-hint">{hint}</span> : null}
    </>}
  </AriaSlider>;
}
