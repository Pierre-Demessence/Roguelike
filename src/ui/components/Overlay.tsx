import type { JSX } from 'preact';

import styles from './Overlay.module.css';

type OverlayVariant = 'opaque' | 'translucent';
type OverlayHeadingTone = 'default' | 'death';

interface OverlayProps {
  children: preact.ComponentChildren;
  class?: string;
  hidden?: boolean;
  variant?: OverlayVariant;
}

interface OverlayContentProps {
  children: preact.ComponentChildren;
  class?: string;
  wide?: boolean;
}

interface OverlayHeadingProps {
  children: preact.ComponentChildren;
  class?: string;
  tone?: OverlayHeadingTone;
}

function cx(...parts: (string | false | undefined)[]): string {
  return parts.filter(Boolean).join(' ');
}

export function Overlay({
  children,
  class: extraClass,
  hidden = false,
  variant = 'opaque',
}: OverlayProps): JSX.Element {
  const cls = cx(
    styles.backdrop,
    variant === 'opaque' && styles.opaque,
    variant === 'translucent' && styles.translucent,
    extraClass,
  );
  return (
    <div class={cls} hidden={hidden}>
      {children}
    </div>
  );
}

export function OverlayContent({
  children,
  class: extraClass,
  wide = false,
}: OverlayContentProps): JSX.Element {
  const cls = cx(styles.content, wide && styles.contentWide, extraClass);
  return <div class={cls}>{children}</div>;
}

export function OverlayHeading({
  children,
  class: extraClass,
  tone = 'default',
}: OverlayHeadingProps): JSX.Element {
  const cls = cx(styles.heading, tone === 'death' && styles.headingDeath, extraClass);
  return <h2 class={cls}>{children}</h2>;
}
