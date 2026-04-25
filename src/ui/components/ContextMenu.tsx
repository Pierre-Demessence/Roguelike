import type preact from 'preact';

import type { ContextMenuEntry, ContextMenuState } from '@/ui/store';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

import { ItemIcon } from '@/ui/components/equipment-grid';
import { computeTooltipPosition } from '@/ui/components/tooltip-position';
import { contextMenu } from '@/ui/store';

import css from './context-menu.module.css';

const SUBMENU_CLOSE_DELAY = 100;

function SubmenuPanel({ children, onMouseEnter, onMouseLeave, parentRef, rowTop }: {
  children: ContextMenuEntry[];
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  parentRef: preact.RefObject<HTMLUListElement | null>;
  rowTop: number;
}) {
  const ref = useRef<HTMLUListElement>(null);

  useLayoutEffect(() => {
    if (!ref.current || !parentRef.current)
      return;
    const parentRect = parentRef.current.getBoundingClientRect();
    const rect = ref.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = parentRect.right;
    if (left + rect.width > vw)
      left = parentRect.left - rect.width;
    left = Math.max(0, left);

    let top = rowTop;
    if (top + rect.height > vh)
      top = Math.max(0, vh - rect.height);

    ref.current.style.left = `${left}px`;
    ref.current.style.top = `${top}px`;
    ref.current.style.visibility = 'visible';
  }, [parentRef, rowTop]);

  return (
    <ul
      ref={ref}
      class={css.submenu}
      data-context-menu
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={{ left: '0px', top: '0px', visibility: 'hidden' }}
    >
      {children.map(child => (
        <li key={child.label}>
          <button
            class={css.entry}
            onClick={() => {
              child.action();
              contextMenu.value = null;
            }}
          >
            {child.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

function ContextMenuPanel({ state }: { state: ContextMenuState }) {
  const ref = useRef<HTMLUListElement>(null);
  const [activeGroup, setActiveGroup] = useState<number | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rowMapRef = useRef<Map<number, HTMLLIElement>>(new Map());

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current != null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimerRef.current = setTimeout(setActiveGroup, SUBMENU_CLOSE_DELAY, null);
  }, [cancelClose]);

  useLayoutEffect(() => {
    if (!ref.current)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(state.clientX, state.clientY, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

  useEffect(() => {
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

  useEffect(() => () => cancelClose(), [cancelClose]);

  return (
    <ul
      ref={ref}
      class={css.contextMenu}
      data-context-menu
      style={{ left: '0px', top: '0px', visibility: 'hidden' }}
    >
      {state.entries.map((entry, i) => {
        if (entry.children) {
          const isActive = activeGroup === i;
          const rowEl = rowMapRef.current.get(i);
          const rowTop = rowEl ? rowEl.getBoundingClientRect().top : 0;
          return (
            <li
              key={entry.label}
              ref={(el) => {
                if (el)
                  rowMapRef.current.set(i, el);
                else
                  rowMapRef.current.delete(i);
              }}
              onMouseEnter={() => {
                cancelClose();
                setActiveGroup(i);
              }}
              onMouseLeave={scheduleClose}
            >
              <button class={`${css.entry} ${css.groupEntry}`} type="button">
                {entry.icon && (
                  <ItemIcon
                    glyph={entry.icon.glyph}
                    fgColor={entry.icon.fgColor}
                    spriteKey={entry.icon.spriteKey}
                    materialId={entry.icon.materialId}
                    spriteTags={entry.icon.spriteTags}
                  />
                )}
                <span class={css.groupLabel}>{entry.label}</span>
                <span class={css.chevron}>▶</span>
              </button>
              {isActive && (
                <SubmenuPanel
                  parentRef={ref}
                  rowTop={rowTop}
                  children={entry.children}
                  onMouseEnter={cancelClose}
                  onMouseLeave={scheduleClose}
                />
              )}
            </li>
          );
        }

        return (
          <li
            key={entry.label}
            onMouseEnter={scheduleClose}
          >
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
        );
      })}
    </ul>
  );
}

export function ContextMenu() {
  const state = contextMenu.value;
  if (!state)
    return null;

  return <ContextMenuPanel state={state} />;
}
