import { useCallback, useEffect, useRef } from 'preact/hooks';

import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { panels } from '@/ui/panel-manager';
import { useEngine } from '@/ui/UIContext';

export function MinimapPanel() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const actions = useEngine();

  const syncCanvas = useCallback(() => {
    actions.setMinimapCanvas(canvasRef.current);
  }, [actions]);

  const panel = panels.value.minimap;
  const open = panel?.open ?? false;

  useEffect(() => {
    syncCanvas();
    return () => actions.setMinimapCanvas(null);
  }, [syncCanvas, actions]);

  // The drawing buffer follows the panel size; without this the browser stretches the default 300x150 buffer.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!open || !canvas || typeof ResizeObserver === 'undefined')
      return;
    const observer = new ResizeObserver(() => actions.resizeMinimap());
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [open, actions]);

  if (!open)
    return null;

  return (
    <FloatingPanel id="minimap" title="Map (m)" minW={100} minH={80}>
      <canvas
        ref={(el) => {
          (canvasRef as { current: HTMLCanvasElement | null }).current = el;
          syncCanvas();
        }}
        style={{ display: 'block', height: '100%', width: '100%' }}
      />
    </FloatingPanel>
  );
}
