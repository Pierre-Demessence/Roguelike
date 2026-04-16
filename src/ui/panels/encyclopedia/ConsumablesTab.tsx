import { content } from '@/content/registry';

import styles from './EncyclopediaPanel.module.css';
import { EntitySprite } from './shared';

export function ConsumablesTab() {
  const templates = content.consumables;

  return (
    <div class={styles.content}>
      <div class={styles.list}>
        {templates.map((t) => {
          const comps = t.components ?? {};
          const r = comps.renderables as Record<string, unknown> | undefined;
          const eff = comps.itemEffects as Record<string, unknown> | undefined;
          const name = typeof r?.name === 'string' ? r.name : t.name;
          const glyph = typeof r?.glyph === 'string' ? r.glyph : '?';
          const fgColor = typeof r?.fgColor === 'string' ? r.fgColor : undefined;
          const spriteKey = typeof r?.spriteKey === 'string' ? r.spriteKey : undefined;
          const effect = eff?.effect as Record<string, unknown> | undefined;
          const effectType = typeof effect?.type === 'string' ? effect.type : '';
          const effectAmount = typeof effect?.amount === 'number' ? effect.amount : 0;
          const info = comps.itemInfos as Record<string, unknown> | undefined;
          const weight = typeof info?.weight === 'number' ? info.weight : 0;
          return (
            <div key={t.name} class={styles.listRow}>
              <EntitySprite glyph={glyph} fgColor={fgColor} spriteKey={spriteKey} />
              <span class={styles.listName}>{name}</span>
              {effectType && (
                <span class={styles.listTag}>
                  {effectType}
                  {' '}
                  {effectAmount}
                </span>
              )}
              {weight > 0 && (
                <span class={styles.listTag}>
                  wt
                  {weight}
                </span>
              )}
            </div>
          );
        })}
        {templates.length === 0 && (
          <div class={styles.listRow}>
            <span class={styles.statLabel}>No consumables registered</span>
          </div>
        )}
      </div>
    </div>
  );
}
