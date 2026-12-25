/**
 * Button — the single button system for the whole app. Every actionable
 * button routes through here so variant, size and state styling can never
 * drift between screens.
 *
 * Variants:
 *   primary    — Sasha orange; the strongest action on the page (one per view)
 *   secondary  — white with a border; quiet alternative
 *   ghost      — borderless text action
 *   soft       — teal-tinted secondary
 *   danger-quiet — destructive inline action (e.g. delete)
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger-quiet';
export type ButtonSize = 'sm' | 'md' | 'lg';

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'lws-btn-primary',
  secondary: 'lws-btn-secondary',
  ghost: 'lws-btn-ghost',
  soft: 'lws-btn-soft',
  'danger-quiet': 'lws-btn-danger-quiet',
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: 'lws-btn-sm',
  md: '',
  lg: 'lws-btn-lg',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
  children: ReactNode;
}

export default function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        'lws-btn',
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
        block ? 'lws-btn-block' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </button>
  );
}
