import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';

import { ItemIcon } from '@/ui/components/equipment-grid';
import { computeTooltipPosition } from '@/ui/components/tooltip-position';
import { gameState, hoveredTile, mouseClientPos, playerStatus, targetingState } from '@/ui/store';
import { validateTarget } from '@/ui/targeting';
import { useEngine } from '@/ui/UIContext';

import tt from './tooltip.module.css';

function TargetingTooltip({ mouse, tile }: { tile: { x: number; y: number }; mouse: { x: number; y: number } }) {
  const ref = useRef<HTMLDivElement>(null);
  const config = targetingState.value;
  const { getMap } = useEngine();

  const info = useMemo(() => {
    if (!config || !tile)
      return null;

    const map = getMap();
    const validity = map ? validateTarget(tile.x, tile.y, map) : { reason: 'No map', valid: false };
    let distance: number | undefined;
    if (config.origin)
      distance = Math.max(Math.abs(tile.x - config.origin.x), Math.abs(tile.y - config.origin.y));

    const lines = config.tooltipInfo?.(tile.x, tile.y, distance) ?? [];
    return { label: config.label, lines, validity };
  }, [tile?.x, tile?.y, config, getMap]);

  useLayoutEffect(() => {
    if (!ref.current || !info)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(mouse.x, mouse.y, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

  if (!info)
    return null;

  return (
    <div
      ref={ref}
      class={`${tt.tooltip} ${tt.map}`}
      style={{ left: '0px', top: '0px', visibility: 'hidden' }}
    >
      <div class={tt.tileLabel}>{info.label}</div>
      {info.lines.length > 0 && (
        <>
          <hr class={tt.separator} />
          {info.lines.map(line => (
            <div key={line} style={{ color: '#ccc', fontSize: '0.85em' }}>{line}</div>
          ))}
        </>
      )}
      {!info.validity.valid && info.validity.reason && (
        <>
          <hr class={tt.separator} />
          <div style={{ color: '#e55', fontSize: '0.85em' }}>{info.validity.reason}</div>
        </>
      )}
    </div>
  );
}

export function MapTooltip() {
  const { getTileTooltipData } = useEngine();
  const tile = hoveredTile.value;
  const mouse = mouseClientPos.value;
  const state = gameState.value;
  const targeting = targetingState.value;
  const ref = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    if (targeting)
      return null;
    return tile && (state === 'playing' || state === 'paused')
      ? getTileTooltipData(tile.x, tile.y)
      : null;
  }, [tile?.x, tile?.y, state, getTileTooltipData, targeting]);

  useLayoutEffect(() => {
    if (!ref.current || !data)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(mouse.x, mouse.y, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

  if (targeting && tile && state === 'playing')
    return <TargetingTooltip tile={tile} mouse={mouse} />;
  const hasEntities = data ? data.entities.length > 0 : false;
  const tileOnly = data && !hasEntities
    && (data.tileLabel === 'Floor' || data.tileLabel === 'Wall');

  if (!data || tileOnly)
    return null;

  return (
    <div
      ref={ref}
      class={`${tt.tooltip} ${tt.map}`}
      style={{ left: '0px', top: '0px', visibility: 'hidden' }}
    >
      <div class={tt.tileLabel}>{data.tileLabel}</div>
      {hasEntities && (
        <>
          <hr class={tt.separator} />
          {data.entities.map(e => (
            <div key={e.entityId} class={tt.entity}>
              <ItemIcon glyph={e.glyph} fgColor={e.fgColor} spriteKey={e.spriteKey} materialId={e.materialId} spriteTags={e.spriteTags} />
              <span class={tt.entityName} style={{ color: e.fgColor }}>
                {e.isPlayer
                  ? `${playerStatus.value?.characterName || 'You'} (You)`
                  : e.dead
                    ? `${e.name} (dead)`
                    : e.level != null
                      ? `Lvl ${e.level} ${e.name}`
                      : e.name}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
