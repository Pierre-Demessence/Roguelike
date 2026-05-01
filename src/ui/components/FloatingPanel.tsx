import type { PanelState } from '@/ui/panel-manager';
import type { Rect } from '@/ui/snap';

import { useCallback, useRef } from 'preact/hooks';

import { bringToFront, panels, updatePanel } from '@/ui/panel-manager';
import { computeSnap, HUD_STRIP_HEIGHT } from '@/ui/snap';

import styles from './FloatingPanel.module.css';

interface FloatingPanelProps {
  id: string;
  children: preact.ComponentChildren;
  closable?: boolean;
  maxH?: number;
  maxW?: number;
  minH?: number;
  minW?: number;
  title: string;
  onClose?: () => void;
}

type Edge = 'right' | 'bottom' | 'corner' | 'left' | 'top' | 'top-left' | 'top-right' | 'bottom-left';

export function FloatingPanel({
  id,
  children,
  closable = true,
  maxH,
  maxW,
  minH = 60,
  minW = 150,
  onClose: onCloseProp,
  title,
}: FloatingPanelProps) {
  const state: PanelState | undefined = panels.value[id];

  const panelRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number; snappedX: boolean; snappedY: boolean } | null>(null);
  const resizeRef = useRef<{ edge: Edge; startX: number; startY: number; origW: number; origH: number; origX: number; origY: number } | null>(null);

  const HYSTERESIS = 15;

  function getOtherPanelRects(): Rect[] {
    const rects: Rect[] = [];
    const all = panels.value;
    for (const pid of Object.keys(all)) {
      if (pid === id || !all[pid].open)
        continue;
      const p = all[pid];
      rects.push({ h: p.h, w: p.w, x: p.x, y: p.y });
    }
    return rects;
  }

  // ── Drag (title bar) ──

  const onTitlePointerDown = useCallback((e: PointerEvent) => {
    if (!state)
      return;
    // Title bar contains buttons (collapse/close) and an opacity slider; clicks on
    // those interactive controls must not start a drag.
    if ((e.target as HTMLElement).closest('button, input'))
      return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = { origX: state.x, origY: state.y, snappedX: false, snappedY: false, startX: e.clientX, startY: e.clientY };
    bringToFront(id);
  }, [id, state?.x, state?.y]);

  const onTitlePointerMove = useCallback((e: PointerEvent) => {
    const d = dragRef.current;
    if (!d)
      return;
    const el = panelRef.current;
    if (!el || !state)
      return;
    const rawX = d.origX + (e.clientX - d.startX);
    const rawY = d.origY + (e.clientY - d.startY);
    const snap = computeSnap(
      { h: state.h, w: state.w, x: rawX, y: rawY },
      getOtherPanelRects(),
      window.innerWidth,
      window.innerHeight,
    );
    // Hysteresis: once snapped, require extra movement to break free
    let nx = rawX;
    let ny = rawY;
    if (snap.snappedX) {
      if (d.snappedX && Math.abs(rawX - snap.x) > HYSTERESIS) {
        d.snappedX = false;
      }
      else {
        nx = snap.x;
        d.snappedX = true;
      }
    }
    else {
      d.snappedX = false;
    }
    if (snap.snappedY) {
      if (d.snappedY && Math.abs(rawY - snap.y) > HYSTERESIS) {
        d.snappedY = false;
      }
      else {
        ny = snap.y;
        d.snappedY = true;
      }
    }
    else {
      d.snappedY = false;
    }
    el.style.transform = `translate(${nx}px, ${ny}px)`;
    el.dataset.dragX = String(nx);
    el.dataset.dragY = String(ny);
  }, [id, state?.w, state?.h]);

  const onTitlePointerUp = useCallback((e: PointerEvent) => {
    const d = dragRef.current;
    if (!d)
      return;
    dragRef.current = null;
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    const el = panelRef.current;
    const nx = el?.dataset.dragX ? Number(el.dataset.dragX) : d.origX;
    const ny = el?.dataset.dragY ? Number(el.dataset.dragY) : d.origY;
    const cx = Math.max(0, Math.min(nx, window.innerWidth - 60));
    const cy = Math.max(0, Math.min(ny, window.innerHeight - HUD_STRIP_HEIGHT));
    updatePanel(id, { x: cx, y: cy });
  }, [id]);

  // ── Resize (edges / corner) ──

  const onResizePointerDown = useCallback((edge: Edge, e: PointerEvent) => {
    if (!state)
      return;
    e.preventDefault();
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    resizeRef.current = { edge, origH: state.h, origW: state.w, origX: state.x, origY: state.y, startX: e.clientX, startY: e.clientY };
    bringToFront(id);
  }, [id, state?.w, state?.h, state?.x, state?.y]);

  const onResizePointerMove = useCallback((e: PointerEvent) => {
    const r = resizeRef.current;
    if (!r)
      return;
    const dx = e.clientX - r.startX;
    const dy = e.clientY - r.startY;
    let nw = r.origW;
    let nh = r.origH;
    let nx = r.origX;
    let ny = r.origY;
    const growsRight = r.edge === 'right' || r.edge === 'corner' || r.edge === 'top-right';
    const growsDown = r.edge === 'bottom' || r.edge === 'corner' || r.edge === 'bottom-left';
    const growsLeft = r.edge === 'left' || r.edge === 'top-left' || r.edge === 'bottom-left';
    const growsUp = r.edge === 'top' || r.edge === 'top-left' || r.edge === 'top-right';
    if (growsRight)
      nw = r.origW + dx;
    if (growsDown)
      nh = r.origH + dy;
    if (growsLeft) {
      nw = r.origW - dx;
      nx = r.origX + dx;
    }
    if (growsUp) {
      nh = r.origH - dy;
      ny = r.origY + dy;
    }
    nw = Math.max(minW, maxW ? Math.min(nw, maxW) : nw);
    nh = Math.max(minH, maxH ? Math.min(nh, maxH) : nh);
    if (growsLeft)
      nx = r.origX + (r.origW - nw);
    if (growsUp)
      ny = r.origY + (r.origH - nh);
    const el = panelRef.current;
    if (el) {
      el.style.width = `${nw}px`;
      el.style.height = `${nh}px`;
      el.style.transform = `translate(${nx}px, ${ny}px)`;
    }
  }, [minW, minH, maxW, maxH]);

  const onResizePointerUp = useCallback((e: PointerEvent) => {
    const r = resizeRef.current;
    if (!r)
      return;
    resizeRef.current = null;
    (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    const el = panelRef.current;
    let nw = el ? el.offsetWidth : r.origW;
    let nh = el ? el.offsetHeight : r.origH;
    nw = Math.max(minW, maxW ? Math.min(nw, maxW) : nw);
    nh = Math.max(minH, maxH ? Math.min(nh, maxH) : nh);
    const growsLeft = r.edge === 'left' || r.edge === 'top-left' || r.edge === 'bottom-left';
    const growsUp = r.edge === 'top' || r.edge === 'top-left' || r.edge === 'top-right';
    const nx = growsLeft ? r.origX + (r.origW - nw) : r.origX;
    const ny = growsUp ? r.origY + (r.origH - nh) : r.origY;
    updatePanel(id, { h: nh, w: nw, x: nx, y: ny });
  }, [id, minW, minH, maxW, maxH]);

  // ── Actions ──

  const onCollapse = useCallback(() => {
    if (!state)
      return;
    updatePanel(id, { collapsed: !state.collapsed });
  }, [id, state?.collapsed]);

  const onClose = useCallback(() => {
    if (onCloseProp)
      onCloseProp();
    else
      updatePanel(id, { open: false });
  }, [id, onCloseProp]);

  const onOpacityInput = useCallback((e: Event) => {
    const val = Math.max(0.2, Math.min(1, Number.parseFloat((e.target as HTMLInputElement).value)));
    updatePanel(id, { bgOpacity: val });
  }, [id]);

  const onPanelPointerDown = useCallback(() => {
    bringToFront(id);
  }, [id]);

  // ── Render ──

  if (!state || !state.open)
    return null;

  const bgColor = `rgba(10, 10, 10, ${state.bgOpacity})`;

  return (
    <div
      ref={panelRef}
      class={styles.panel}
      style={{
        background: bgColor,
        height: state.collapsed ? '26px' : `${state.h}px`,
        transform: `translate(${state.x}px, ${state.y}px)`,
        width: `${state.w}px`,
        zIndex: state.zIndex,
      }}
      role="dialog"
      aria-label={title}
      onPointerDown={onPanelPointerDown}
    >
      {/* Title bar — drag handle */}
      <div
        class={styles.titlebar}
        onPointerDown={onTitlePointerDown}
        onPointerMove={onTitlePointerMove}
        onPointerUp={onTitlePointerUp}
      >
        <span class={styles.title}>{title}</span>
        <div class={styles.controls}>
          <input
            class={styles.opacity}
            type="range"
            min="0.2"
            max="1"
            step="0.05"
            value={state.bgOpacity}
            onInput={onOpacityInput}
            title="Background opacity"
          />
          <button class={styles.btnCollapse} onClick={onCollapse} title={state.collapsed ? 'Expand' : 'Collapse'}>
            {state.collapsed ? '▼' : '▲'}
          </button>
          {closable && (
            <button class={styles.btnClose} onClick={onClose} title="Close">×</button>
          )}
        </div>
      </div>

      {/* Content */}
      {!state.collapsed && (
        <div class={styles.content}>
          {children}
        </div>
      )}

      {/* Resize handles */}
      {!state.collapsed && (
        <>
          <div
            class={`${styles.resize} ${styles.resizeTop}`}
            onPointerDown={e => onResizePointerDown('top', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeLeft}`}
            onPointerDown={e => onResizePointerDown('left', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeRight}`}
            onPointerDown={e => onResizePointerDown('right', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeBottom}`}
            onPointerDown={e => onResizePointerDown('bottom', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeTopLeft}`}
            onPointerDown={e => onResizePointerDown('top-left', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeTopRight}`}
            onPointerDown={e => onResizePointerDown('top-right', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeBottomLeft}`}
            onPointerDown={e => onResizePointerDown('bottom-left', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
          <div
            class={`${styles.resize} ${styles.resizeCorner}`}
            onPointerDown={e => onResizePointerDown('corner', e)}
            onPointerMove={onResizePointerMove}
            onPointerUp={onResizePointerUp}
          />
        </>
      )}
    </div>
  );
}
