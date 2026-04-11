import { playerStatus } from '@/ui/store';

export function HudStrip() {
  const status = playerStatus.value;
  if (!status)
    return null;

  const hpPct = status.maxHp > 0
    ? Math.max(0, Math.min(100, (status.hp / status.maxHp) * 100))
    : 0;
  const mpPct = status.maxMp > 0
    ? Math.max(0, Math.min(100, (status.mp / status.maxMp) * 100))
    : 0;

  return (
    <div class="hud-strip">
      <div class="hud-strip__bar">
        <span class="hud-strip__label">HP</span>
        <div class="hud-strip__track">
          <div class="hud-strip__fill hud-strip__fill--hp" style={{ width: `${hpPct}%` }} />
        </div>
        <span class="hud-strip__value">
          {status.hp}
          /
          {status.maxHp}
        </span>
      </div>
      <div class="hud-strip__bar">
        <span class="hud-strip__label">MP</span>
        <div class="hud-strip__track">
          <div class="hud-strip__fill hud-strip__fill--mp" style={{ width: `${mpPct}%` }} />
        </div>
        <span class="hud-strip__value">
          {status.mp}
          /
          {status.maxMp}
        </span>
      </div>
      <span class="hud-strip__depth">
        D:
        {status.dungeonLevel}
      </span>
    </div>
  );
}
