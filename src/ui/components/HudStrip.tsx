import { playerStatus } from '@/ui/store';

import styles from './HudStrip.module.css';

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
    <div class={styles.strip}>
      <div class={styles.bar}>
        <span class={styles.label}>HP</span>
        <div class={styles.track}>
          <div class={`${styles.fill} ${styles.fillHp}`} style={{ width: `${hpPct}%` }} />
        </div>
        <span class={styles.value}>
          {status.hp}
          /
          {status.maxHp}
        </span>
      </div>
      <div class={styles.bar}>
        <span class={styles.label}>MP</span>
        <div class={styles.track}>
          <div class={`${styles.fill} ${styles.fillMp}`} style={{ width: `${mpPct}%` }} />
        </div>
        <span class={styles.value}>
          {status.mp}
          /
          {status.maxMp}
        </span>
      </div>
      <span class={styles.depth}>
        D:
        {status.dungeonLevel}
      </span>
      <span class={styles.level}>
        Lv:
        {status.level}
      </span>
      <span class={styles.xp}>
        XP:
        {status.xp}
        /
        {status.xpToNextLevel}
      </span>
      <span class={styles.gold}>
        $
        {status.gold}
      </span>
      <span class={styles.turn}>
        T:
        {status.turnNumber}
      </span>
      <span class={styles.time}>{status.gameTime}</span>
    </div>
  );
}
