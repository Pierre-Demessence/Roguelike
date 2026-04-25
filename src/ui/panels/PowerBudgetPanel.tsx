import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { powerBudget } from '@/ui/store';

import styles from './PowerBudgetPanel.module.css';

const TIPS = {
  floor: 'Live per-floor budget and player power.',
  calibration:
    'Starting-player power baseline. Computed once at boot by '
    + 'enumerating every starting race × class combo at level 1.',
  combo:
    'Power P of each starting race × class combo at level 1, with '
    + 'starting gear. Min / mean / max across every combo enumerated '
    + 'by the calibrator. D₀ is derived from the mean (scaled by α).',
  d0:
    'Calibration constant. The "power unit" for this game — the P of '
    + 'an average starting player. All per-floor budgets scale from '
    + 'D₀. Changing starting races, classes, or gear recomputes it.',
  dFloor:
    'Target challenge power for this floor. '
    + 'D(floor) = D₀ · α · growth(floor). Floor 1 ≈ D₀.',
  enemies:
    'Sum of P of every living enemy on this floor, vs the enemy '
    + 'budget share (70% of D). Δ = realized − budget. Positive Δ = '
    + 'floor is harder than the design target; negative = easier.',
  hazards:
    'Environmental hazards (traps, fire, etc.) are not wired yet. '
    + 'Budget share (10% of D) is reserved for step 5+.',
  loot:
    'Sum of P of every unequipped item on the floor, vs the loot '
    + 'budget share (20% of D). Δ near 0 means item drops are '
    + 'on-target for the floor.',
  pPlayer:
    'Current power of the player entity. Sum of stat-weighted '
    + 'attributes, racial baseline (level-scaled), equipped-item P, '
    + 'and any enchantments.',
  realized:
    'Realized vs Budget. Left = actual P on the floor right now. '
    + 'Right = the design budget derived from D. Large Δ flags '
    + 'mispriced content or generator drift.',
  spread:
    '(max − min) / mean across starting combos. Diagnostic: > 20% '
    + 'means starting combos are unbalanced (some players start '
    + 'materially stronger than others). Target < 20%.',
} as const;

/**
 * Dev overlay (DEV-only) — surfaces power-budget calibration & realized
 * power per turn. Toggled with `b` in development builds; tree-shaken
 * out of production builds via `import.meta.env.DEV`.
 *
 * See docs/gamedesign/power-budget.md and docs/agent/README.md.
 */
export function PowerBudgetPanel() {
  const snapshot = powerBudget.value;
  if (!snapshot) {
    return (
      <FloatingPanel id="power-budget" title="Power Budget (b)" minW={260} minH={120}>
        <div class={styles.empty}>Waiting for first turn…</div>
      </FloatingPanel>
    );
  }

  const fmt = (n: number) => n.toFixed(1);
  const fmtPct = (n: number) => `${(n * 100).toFixed(1)}%`;

  const enemyDelta = snapshot.realizedEnemies - snapshot.budgetEnemy;
  const lootDelta = snapshot.realizedLoot - snapshot.budgetLoot;
  const spreadAlert = snapshot.spread > 0.20;

  return (
    <FloatingPanel id="power-budget" title="Power Budget (b)" minW={260} minH={200}>
      <div class={styles.root}>
        <div class={styles.section}>
          <div class={styles.sectionTitle} title={TIPS.calibration}>Calibration</div>
          <Row label="D₀" tip={TIPS.d0} value={fmt(snapshot.D_0)} />
          <Row
            label="Combo P (min/mean/max)"
            tip={TIPS.combo}
            value={`${fmt(snapshot.startingComboMin)} / ${fmt(snapshot.startingComboMean)} / ${fmt(snapshot.startingComboMax)}`}
          />
          <Row
            alert={spreadAlert}
            hint={spreadAlert ? '⚠ above 20% gate' : undefined}
            label="Spread"
            tip={TIPS.spread}
            value={fmtPct(snapshot.spread)}
          />
        </div>

        <div class={styles.section}>
          <div class={styles.sectionTitle} title={TIPS.floor}>
            Floor
            {snapshot.dungeonLevel}
          </div>
          <Row label="D(floor)" tip={TIPS.dFloor} value={fmt(snapshot.D_floor)} />
          <Row label="P(player)" tip={TIPS.pPlayer} value={fmt(snapshot.pPlayer)} />
        </div>

        <div class={styles.section}>
          <div class={styles.sectionTitle} title={TIPS.realized}>Budget vs Realized</div>
          <Row
            hint={`Δ ${fmt(enemyDelta)}`}
            label={`Enemies (${snapshot.realizedEnemyCount})`}
            tip={TIPS.enemies}
            value={`${fmt(snapshot.realizedEnemies)} / ${fmt(snapshot.budgetEnemy)}`}
          />
          <Row
            hint={`Δ ${fmt(lootDelta)}`}
            label={`Loot (${snapshot.realizedLootCount})`}
            tip={TIPS.loot}
            value={`${fmt(snapshot.realizedLoot)} / ${fmt(snapshot.budgetLoot)}`}
          />
          <Row
            hint="not yet wired"
            label="Hazards (0)"
            tip={TIPS.hazards}
            value={`${fmt(snapshot.realizedHazards)} / ${fmt(snapshot.budgetHazard)}`}
          />
        </div>
      </div>
    </FloatingPanel>
  );
}

interface RowProps {
  alert?: boolean;
  hint?: string;
  label: string;
  tip?: string;
  value: string;
}

function Row({ alert, hint, label, tip, value }: RowProps) {
  return (
    <div class={`${styles.row} ${alert ? styles.alert : ''}`} title={tip}>
      <div class={styles.label}>{label}</div>
      <div class={styles.value}>{value}</div>
      {hint && <div class={styles.hint}>{hint}</div>}
    </div>
  );
}
