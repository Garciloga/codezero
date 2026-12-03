/*
 * Button · the one button of the platform (rediseño fase 1).
 * Six variants, three sizes, every state: hover, keyboard focus, pressed, loading, disabled, success.
 * Pass `href` for navigation (renders a link); otherwise it renders a <button>.
 */
import Link from 'next/link';
import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { IconCheck } from './icons';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'on-dark' | 'on-dark-ghost';
export type ButtonSize = 'sm' | 'md' | 'lg';

type Common = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  /** Shows a spinner, keeps the width and blocks a second press. */
  loading?: boolean;
  /** Text read while loading, e.g. «Guardando…». */
  loadingText?: ReactNode;
  /** Brief confirmation after a save; the caller clears it after about 1.5 s. */
  success?: boolean;
  successText?: ReactNode;
  icon?: ReactNode;
  className?: string;
  children?: ReactNode;
};
type AsButton = Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & { href?: undefined; ref?: Ref<HTMLButtonElement> };
type AsLink = Common & { href: string; prefetch?: boolean; target?: string; rel?: string; 'aria-label'?: string; onClick?: () => void };
export type ButtonProps = AsButton | AsLink;

export function buttonClass({ variant = 'primary', size = 'md', block, success, className }: Pick<Common, 'variant' | 'size' | 'block' | 'success' | 'className'>) {
  return ['gui-btn', `gui-btn--${success ? 'success' : variant}`, size !== 'md' && `gui-btn--${size}`, block && 'gui-btn--block', className].filter(Boolean).join(' ');
}

export function Button(props: ButtonProps) {
  const { variant, size, block, loading, loadingText, success, successText, icon, className, children } = props;
  const cls = buttonClass({ variant, size, block, success, className });
  const content = loading
    ? <><span className="gui-spin" aria-hidden="true" />{loadingText ?? children}</>
    : success
      ? <><IconCheck />{successText ?? children}</>
      : <>{icon}{children}</>;
  if ('href' in props && props.href !== undefined) {
    const { href, prefetch, target, rel, onClick } = props;
    return <Link href={href} prefetch={prefetch ?? false} target={target} rel={rel} onClick={onClick} aria-label={props['aria-label']} className={cls}>{content}</Link>;
  }
  const { variant: _v, size: _s, block: _b, loading: _l, loadingText: _lt, success: _sc, successText: _st, icon: _i, className: _c, children: _ch, type, disabled, ...rest } = props as AsButton;
  return <button {...rest} type={type ?? 'button'} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} data-loading={loading ? 'true' : undefined}>{content}</button>;
}

export function ButtonGroup({ children, align = 'start', className }: { children: ReactNode; align?: 'start' | 'end'; className?: string }) {
  return <div className={['gui-btn-group', align === 'end' && 'gui-btn-group--end', className].filter(Boolean).join(' ')}>{children}</div>;
}
