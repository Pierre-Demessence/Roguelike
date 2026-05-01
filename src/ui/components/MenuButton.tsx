import type { JSX } from 'preact';

import styles from './MenuButton.module.css';

type MenuButtonVariant = 'default' | 'dim' | 'danger';

interface MenuButtonProps {
  children: preact.ComponentChildren;
  class?: string;
  disabled?: boolean;
  onClick?: JSX.MouseEventHandler<HTMLButtonElement>;
  small?: boolean;
  type?: 'button' | 'submit';
  variant?: MenuButtonVariant;
}

export function MenuButton({
  children,
  class: extraClass,
  disabled = false,
  onClick,
  small = false,
  type = 'button',
  variant = 'default',
}: MenuButtonProps): JSX.Element {
  const cls = [
    styles.btn,
    variant === 'dim' && styles.dim,
    variant === 'danger' && styles.danger,
    small && styles.small,
    extraClass,
  ].filter(Boolean).join(' ');

  return (
    <button class={cls} disabled={disabled} onClick={onClick} type={type}>
      {children}
    </button>
  );
}
