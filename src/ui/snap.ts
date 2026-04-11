export interface Rect {
  h: number;
  w: number;
  x: number;
  y: number;
}

export interface SnapResult {
  snappedX: boolean;
  snappedY: boolean;
  x: number;
  y: number;
}

const SNAP_THRESHOLD = 10;
// Must stay in sync with .hud-strip { height } in style.css
export const HUD_STRIP_HEIGHT = 28;

function rangesOverlap(aMin: number, aMax: number, bMin: number, bMax: number): boolean {
  return aMin <= bMax && bMin <= aMax;
}

/** Calculate snap-adjusted position for a dragged panel, snapping edges to viewport bounds, the bottom HUD bar, and other panels. */
export function computeSnap(
  panel: Rect,
  others: Rect[],
  vw: number,
  vh: number,
): SnapResult {
  let bestX = panel.x;
  let bestY = panel.y;
  let bestDx = Infinity;
  let bestDy = Infinity;

  const left = panel.x;
  const right = panel.x + panel.w;
  const top = panel.y;
  const bottom = panel.y + panel.h;

  // Snap to viewport edges
  checkX(0 - left); // left edge → viewport left
  checkX(vw - right); // right edge → viewport right
  checkY(0 - top); // top edge → viewport top
  checkY(vh - bottom); // bottom edge → viewport bottom

  // Snap to HUD strip top edge
  const hudTop = vh - HUD_STRIP_HEIGHT;
  checkY(hudTop - bottom); // bottom edge → HUD strip top

  // Snap to other panels (only when they physically overlap on the perpendicular axis)
  for (const o of others) {
    const oLeft = o.x;
    const oRight = o.x + o.w;
    const oTop = o.y;
    const oBottom = o.y + o.h;

    const overlapV = rangesOverlap(top, bottom, oTop, oBottom);
    const overlapH = rangesOverlap(left, right, oLeft, oRight);

    if (overlapV) {
      // Horizontal: align left/right edges to other panel edges
      checkX(oLeft - left); // my left → their left
      checkX(oRight - left); // my left → their right
      checkX(oLeft - right); // my right → their left
      checkX(oRight - right); // my right → their right
    }

    if (overlapH) {
      // Vertical: align top/bottom edges to other panel edges
      checkY(oTop - top); // my top → their top
      checkY(oBottom - top); // my top → their bottom
      checkY(oTop - bottom); // my bottom → their top
      checkY(oBottom - bottom); // my bottom → their bottom
    }
  }

  return {
    snappedX: bestDx <= SNAP_THRESHOLD,
    snappedY: bestDy <= SNAP_THRESHOLD,
    x: bestDx <= SNAP_THRESHOLD ? bestX : panel.x,
    y: bestDy <= SNAP_THRESHOLD ? bestY : panel.y,
  };

  function checkX(delta: number) {
    const abs = Math.abs(delta);
    if (abs < bestDx) {
      bestDx = abs;
      bestX = panel.x + delta;
    }
  }

  function checkY(delta: number) {
    const abs = Math.abs(delta);
    if (abs < bestDy) {
      bestDy = abs;
      bestY = panel.y + delta;
    }
  }
}
