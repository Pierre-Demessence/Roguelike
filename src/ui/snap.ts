export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SnapResult {
  x: number;
  y: number;
  snappedX: boolean;
  snappedY: boolean;
}

const SNAP_THRESHOLD = 10;

/** Calculate snap-adjusted position for a dragged panel, snapping edges to viewport bounds and other panels. */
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
  checkX(0 - left);              // left edge → viewport left
  checkX(vw - right);            // right edge → viewport right
  checkY(0 - top);               // top edge → viewport top
  checkY(vh - bottom);           // bottom edge → viewport bottom

  // Snap to other panels
  for (const o of others) {
    const oLeft = o.x;
    const oRight = o.x + o.w;
    const oTop = o.y;
    const oBottom = o.y + o.h;

    // Horizontal: align left/right edges to other panel edges
    checkX(oLeft - left);         // my left → their left
    checkX(oRight - left);        // my left → their right
    checkX(oLeft - right);        // my right → their left
    checkX(oRight - right);       // my right → their right

    // Vertical: align top/bottom edges to other panel edges
    checkY(oTop - top);           // my top → their top
    checkY(oBottom - top);        // my top → their bottom
    checkY(oTop - bottom);        // my bottom → their top
    checkY(oBottom - bottom);     // my bottom → their bottom
  }

  return {
    x: bestDx <= SNAP_THRESHOLD ? bestX : panel.x,
    y: bestDy <= SNAP_THRESHOLD ? bestY : panel.y,
    snappedX: bestDx <= SNAP_THRESHOLD,
    snappedY: bestDy <= SNAP_THRESHOLD,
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
