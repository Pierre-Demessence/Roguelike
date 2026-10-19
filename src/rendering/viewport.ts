const MIN_CELLS = 10;
const MAX_CELLS_WIDE = 80;

/**
 * How many map cells the main canvas shows for a window of the given pixel
 * size. Rounds up so the canvas always covers the window: the partial last
 * cell is clipped by the page instead of the canvas being stretched, which
 * would distort every tile.
 */
export function computeViewport(windowW: number, windowH: number, cell: number): { vpH: number; vpW: number } {
  return {
    vpH: Math.max(MIN_CELLS, Math.ceil(windowH / cell)),
    vpW: Math.min(MAX_CELLS_WIDE, Math.max(MIN_CELLS, Math.ceil(windowW / cell))),
  };
}
