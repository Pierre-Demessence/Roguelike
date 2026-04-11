import { describe, expect, it } from 'vitest';

import { computeSnap, HUD_STRIP_HEIGHT } from './snap';

const VW = 1000;
const VH = 800;

describe('computeSnap', () => {
  describe('viewport edges', () => {
    it('snaps to left viewport edge', () => {
      const result = computeSnap({ h: 100, w: 200, x: 3, y: 100 }, [], VW, VH);
      expect(result.snappedX).toBe(true);
      expect(result.x).toBe(0);
    });

    it('snaps to right viewport edge', () => {
      const result = computeSnap({ h: 100, w: 200, x: 795, y: 100 }, [], VW, VH);
      expect(result.snappedX).toBe(true);
      expect(result.x).toBe(800);
    });

    it('snaps to top viewport edge', () => {
      const result = computeSnap({ h: 100, w: 200, x: 100, y: 5 }, [], VW, VH);
      expect(result.snappedY).toBe(true);
      expect(result.y).toBe(0);
    });

    it('snaps to bottom viewport edge', () => {
      const result = computeSnap({ h: 100, w: 200, x: 100, y: 695 }, [], VW, VH);
      expect(result.snappedY).toBe(true);
      expect(result.y).toBe(700);
    });
  });

  describe('hUD strip', () => {
    it('snaps panel bottom to HUD strip top edge', () => {
      const hudTop = VH - HUD_STRIP_HEIGHT; // 772
      const result = computeSnap({ h: 100, w: 200, x: 100, y: hudTop - 100 + 3 }, [], VW, VH);
      expect(result.snappedY).toBe(true);
      expect(result.y).toBe(hudTop - 100);
    });
  });

  describe('panel-to-panel snapping with overlap check', () => {
    it('snaps horizontally when panels vertically overlap', () => {
      const other = { h: 100, w: 200, x: 300, y: 100 };
      // Panel at y=120 overlaps vertically with other at y=100..200
      const result = computeSnap({ h: 80, w: 150, x: 148, y: 120 }, [other], VW, VH);
      expect(result.snappedX).toBe(true);
      expect(result.x).toBe(150); // right edge (148+150=298) → other left (300), so x = 300-150 = 150
    });

    it('does NOT snap horizontally when panels do NOT vertically overlap', () => {
      const other = { h: 100, w: 200, x: 300, y: 100 };
      // Panel at y=500 does not overlap vertically with other at y=100..200
      const result = computeSnap({ h: 80, w: 150, x: 148, y: 500 }, [other], VW, VH);
      // Viewport left dist=148, right dist=702 — both > threshold. No panel snap either.
      expect(result.snappedX).toBe(false);
    });

    it('snaps vertically when panels horizontally overlap', () => {
      const other = { h: 100, w: 200, x: 100, y: 300 };
      // Panel at x=150 overlaps horizontally with other at x=100..300
      const result = computeSnap({ h: 80, w: 150, x: 150, y: 218 }, [other], VW, VH);
      expect(result.snappedY).toBe(true);
      expect(result.y).toBe(220); // bottom (218+80=298) → other top (300), so y = 300-80 = 220
    });

    it('does NOT snap vertically when panels do NOT horizontally overlap', () => {
      const other = { h: 100, w: 200, x: 100, y: 300 };
      // Panel at x=600 does not overlap horizontally with other at x=100..300
      const result = computeSnap({ h: 80, w: 150, x: 600, y: 218 }, [other], VW, VH);
      // Nearest viewport Y snap: top dist=218, bottom dist=800-(218+80)=502. Neither within 10.
      expect(result.snappedY).toBe(false);
    });

    it('snaps when panels fully overlap vertically', () => {
      const other = { h: 100, w: 200, x: 300, y: 100 };
      // Both span y=100..200 — full vertical overlap
      const result = computeSnap({ h: 100, w: 150, x: 148, y: 100 }, [other], VW, VH);
      expect(result.snappedX).toBe(true);
      expect(result.x).toBe(150);
    });

    it('snaps when panels are exactly adjacent (shared edge)', () => {
      const other = { h: 100, w: 200, x: 300, y: 100 };
      // Panel spans y=0..100, other spans y=100..200 — adjacent at y=100
      const result = computeSnap({ h: 100, w: 150, x: 148, y: 0 }, [other], VW, VH);
      expect(result.snappedX).toBe(true);
      expect(result.x).toBe(150);
    });
  });

  describe('no snap beyond threshold', () => {
    it('does not snap when far from any edge', () => {
      const result = computeSnap({ h: 100, w: 200, x: 400, y: 300 }, [], VW, VH);
      expect(result.snappedX).toBe(false);
      expect(result.snappedY).toBe(false);
      expect(result.x).toBe(400);
      expect(result.y).toBe(300);
    });
  });
});
