import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';

import { computeTooltipPosition } from '@/ui/components/tooltip-position';
import { contextMenu } from '@/ui/store';

import css from './context-menu.module.css';

export function ContextMenu() {
  const state = contextMenu.value;
  const ref = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (!ref.current || !state)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(state.clientX, state.clientY, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

  useEffect(() => {
    if (!state)
      return;

    function onMouseDown(e: MouseEvent) {
      if (ref.current?.contains(e.target as Node))
        return;
      contextMenu.value = null;
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        contextMenu.value = null;
        e.stopPropagation();
      }
    }

    document.addEventListener('mousedown', onMouseDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', onMouseDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [state]);

  if (!state)
    return null;

  return (
    <ul
      ref={ref}
      class={css.contextMenu}
      style={{ left: '0px', top: '0px', visibility: 'hidden' }}
    >
      {state.entries.map(entry => (
        <li key={entry.label}>
          <button
            class={css.entry}
            onClick={() => {
              entry.action();
              contextMenu.value = null;
            }}
          >
            {entry.label}
          </button>
        </li>
      ))}
    </ul>
  );
}
