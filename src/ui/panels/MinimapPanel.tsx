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

  useEffect(() => {
    syncCanvas();
    return () => actions.setMinimapCanvas(null);
  }, [syncCanvas, actions]);

  const panel = panels.value.minimap;
  if (!panel?.open)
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
