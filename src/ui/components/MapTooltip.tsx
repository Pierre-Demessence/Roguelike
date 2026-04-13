import { useLayoutEffect, useMemo, useRef } from 'preact/hooks';

import { ItemIcon } from '@/ui/components/equipment-grid';
import { computeTooltipPosition } from '@/ui/components/tooltip-position';
import { gameState, hoveredTile, mouseClientPos, playerStatus } from '@/ui/store';
import { useEngine } from '@/ui/UIContext';

import tt from './tooltip.module.css';

export function MapTooltip() {
  const { getTileTooltipData } = useEngine();
  const tile = hoveredTile.value;
  const mouse = mouseClientPos.value;
  const state = gameState.value;
  const ref = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    return tile && (state === 'playing' || state === 'paused')
      ? getTileTooltipData(tile.x, tile.y)
      : null;
  }, [tile?.x, tile?.y, state, getTileTooltipData]);

  useLayoutEffect(() => {
    if (!ref.current || !data)
      return;
    const rect = ref.current.getBoundingClientRect();
    const pos = computeTooltipPosition(mouse.x, mouse.y, rect.width, rect.height);
    ref.current.style.left = `${pos.left}px`;
    ref.current.style.top = `${pos.top}px`;
    ref.current.style.visibility = 'visible';
  });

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
      {data.visible && hasEntities && (
        <>
          <hr class={tt.separator} />
          {data.entities.map(e => (
            <div key={e.entityId} class={tt.entity}>
              <ItemIcon glyph={e.glyph} fgColor={e.fgColor} spriteKey={e.spriteKey} materialId={e.materialId} />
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
