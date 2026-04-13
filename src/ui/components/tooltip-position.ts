const OFFSET = 12;

// Bottom-left corner of tooltip at top-right of cursor
export function computeTooltipPosition(
  mouseX: number,
  mouseY: number,
  tooltipW: number,
  tooltipH: number,
  viewportW = window.innerWidth,
  viewportH = window.innerHeight,
): { left: number; top: number } {
  let left = mouseX + OFFSET;
  let top = mouseY - OFFSET - tooltipH;

  if (left + tooltipW > viewportW)
    left = mouseX - OFFSET - tooltipW;

  if (top < 0)
    top = mouseY + OFFSET;

  left = Math.max(0, left);
  top = Math.max(0, Math.min(top, viewportH - tooltipH));

  return { left, top };
}
