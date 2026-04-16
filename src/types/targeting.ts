import type { AoEShape } from '@/mechanics/aoe';
import type { Point } from '@/mechanics/line';

export interface TargetValidity {
  reason?: string;
  valid: boolean;
}

export interface TargetingConfig {
  aoeShape?: AoEShape;
  label: string;

  maxRange?: number;
  minRange?: number;
  mode: string;
  origin?: Point;

  requiresLOS?: boolean;

  showAoEPreview?: boolean;
  showRangeOverlay?: boolean;
  showTrajectory?: boolean;

  onCancel: () => void;
  onConfirm: (target: Point, affectedTiles: Point[]) => void;
  tooltipInfo?: (x: number, y: number, distance?: number) => string[];
  validate?: (x: number, y: number) => TargetValidity;
}
