import type { DevStat } from '@/game/devtools';

import { useSignal } from '@preact/signals';

import { devToggles } from '@/dev/dev-mode';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { panels } from '@/ui/panel-manager';
import { gameState } from '@/ui/store';
import { useEngine } from '@/ui/UIContext';

import {
  openGiveItemMenu,
  openSpawnConsumableMenu,
  openSpawnEnemyMenu,
  openSpawnItemMenu,
  startInspect,
  startKill,
  startTeleport,
} from './devtools-menus';
import styles from './DevToolsPanel.module.css';

const STAT_OPTIONS: DevStat[] = ['hp', 'maxHp', 'mp', 'maxMp', 'gold', 'level', 'xp'];

/**
 * DevTools panel — see docs/plans/cheat-console.md.
 *
 * Mounted only when `import.meta.env.DEV`. Action buttons either call
 * `actions.dev.*` (instant cheats) or flip render-only toggles in
 * `devToggles`. Spawn / teleport / inspect / etc. are stubbed pending
 * targeting-system landing.
 */
export function DevToolsPanel() {
  const actions = useEngine();
  const panel = panels.value.devtools;
  const fovDisabled = devToggles.disableFov.value;
  const showAll = devToggles.showAllEntities.value;
  const godMode = devToggles.godMode.value;
  const jumpFloor = useSignal(2);
  const hurtAmount = useSignal(5);
  const statKey = useSignal<DevStat>('hp');
  const statValue = useSignal(10);
  if (!panel?.open)
    return null;

  const dev = actions.dev;
  const playing = gameState.value === 'playing';
  const disabled = !playing || !dev;

  const toggleDisableFov = () => {
    devToggles.disableFov.value = !devToggles.disableFov.value;
    actions.requestRender();
  };
  const toggleShowAll = () => {
    devToggles.showAllEntities.value = !devToggles.showAllEntities.value;
    actions.requestRender();
  };
  const toggleGodMode = () => {
    devToggles.godMode.value = !devToggles.godMode.value;
  };
  const onJumpInput = (e: Event) => {
    jumpFloor.value = Number((e.target as HTMLInputElement).value) || 1;
  };
  const onHurtInput = (e: Event) => {
    hurtAmount.value = Number((e.target as HTMLInputElement).value) || 1;
  };
  const onStatKeyInput = (e: Event) => {
    statKey.value = (e.target as HTMLSelectElement).value as DevStat;
  };
  const onStatValueInput = (e: Event) => {
    statValue.value = Number((e.target as HTMLInputElement).value) || 0;
  };

  const openMenu = (ev: MouseEvent, kind: 'give' | 'spawnConsumable' | 'spawnEnemy' | 'spawnItem') => {
    if (!dev)
      return;
    const map = actions.getMap();
    if (!map)
      return;
    const opts = { clientX: ev.clientX, clientY: ev.clientY, dev, map, playerPos: actions.getPlayerPosition() };
    if (kind === 'spawnEnemy')
      openSpawnEnemyMenu(opts);
    else if (kind === 'spawnItem')
      openSpawnItemMenu(opts);
    else if (kind === 'spawnConsumable')
      openSpawnConsumableMenu(opts);
    else openGiveItemMenu(opts);
  };

  const devAction = (kind: 'inspect' | 'kill' | 'tp') => {
    if (!dev)
      return;
    const map = actions.getMap();
    if (!map)
      return;
    const opts = { clientX: 0, clientY: 0, dev, map, playerPos: actions.getPlayerPosition() };
    if (kind === 'tp')
      startTeleport(opts);
    else if (kind === 'kill')
      startKill(opts);
    else startInspect(opts);
  };

  return (
    <FloatingPanel id="devtools" title="DevTools (DEV)" minW={260} minH={200}>
      <div class={styles.body}>

        <Section label="Player">
          <Btn icon="❤️" label="Heal" onClick={() => dev?.heal()} disabled={disabled} />
          <Toggle icon="🛡️" label="God" value={godMode} onToggle={toggleGodMode} title="Player takes 0 damage from attacks" />
          <div class={styles.jumpRow}>
            <input
              class={styles.jumpInput}
              type="number"
              min={1}
              max={9999}
              value={hurtAmount.value}
              onInput={onHurtInput}
              disabled={disabled}
              title="HP damage to apply"
            />
            <Btn icon="💔" label="Hurt" onClick={() => dev?.hurt(hurtAmount.value)} disabled={disabled} />
          </div>
          <div class={styles.statRow}>
            <select
              class={styles.statSelect}
              value={statKey.value}
              onChange={onStatKeyInput}
              disabled={disabled}
            >
              {STAT_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              class={styles.jumpInput}
              type="number"
              min={0}
              max={999999}
              value={statValue.value}
              onInput={onStatValueInput}
              disabled={disabled}
              title="New stat value"
            />
            <Btn icon="📊" label="Set" onClick={() => dev?.setStat(statKey.value, statValue.value)} disabled={disabled} />
          </div>
        </Section>

        <Section label="World">
          <Btn icon="👁️" label="Reveal" onClick={() => dev?.revealMap()} disabled={disabled} />
          <div class={styles.jumpRow}>
            <input
              class={styles.jumpInput}
              type="number"
              min={1}
              max={999}
              value={jumpFloor.value}
              onInput={onJumpInput}
              disabled={disabled}
              title="Floor number to jump to"
            />
            <Btn icon="🪶" label="Jump" onClick={() => dev?.jumpToFloor(jumpFloor.value)} disabled={disabled} />
          </div>
          <Btn icon="💀" label="Kill All" onClick={() => dev?.killAllVisible()} disabled={disabled} />
        </Section>

        <Section label="Inspection">
          <Toggle
            icon="🌫️"
            label="Disable FOV"
            value={fovDisabled}
            onToggle={toggleDisableFov}
            title="Render-only — session-only, never saved"
          />
          <Toggle
            icon="👻"
            label="Show All"
            value={showAll}
            onToggle={toggleShowAll}
            title="Render-only — session-only, never saved"
          />
        </Section>

        <Section label="Spawn">
          <Btn icon="👾" label="Enemy" disabled={disabled} onClick={ev => openMenu(ev, 'spawnEnemy')} />
          <Btn icon="⚔️" label="Item" disabled={disabled} onClick={ev => openMenu(ev, 'spawnItem')} />
          <Btn icon="🧪" label="Potion" disabled={disabled} onClick={ev => openMenu(ev, 'spawnConsumable')} />
          <Btn icon="📦" label="Give" disabled={disabled} onClick={ev => openMenu(ev, 'give')} />
        </Section>

        <Section label="Debug">
          <Btn icon="🔀" label="TP" disabled={disabled} onClick={() => devAction('tp')} />
          <Btn icon="🎯" label="Kill" disabled={disabled} onClick={() => devAction('kill')} />
          <Btn icon="🔍" label="Inspect" disabled={disabled} onClick={() => devAction('inspect')} />
        </Section>

      </div>
    </FloatingPanel>
  );
}

interface SectionProps { children: preact.ComponentChildren; label: string }
function Section({ children, label }: SectionProps) {
  return (
    <div class={styles.section}>
      <div class={styles.sectionLabel}>{label}</div>
      <div class={styles.row}>{children}</div>
    </div>
  );
}

interface BtnProps { disabled?: boolean; icon: string; label: string; title?: string; onClick?: (ev: MouseEvent) => void }
function Btn({ disabled, icon, label, onClick, title }: BtnProps) {
  return (
    <button
      type="button"
      class={styles.btn}
      onClick={onClick as ((ev: Event) => void) | undefined}
      disabled={disabled}
      title={title ?? label}
    >
      <span class={styles.icon}>{icon}</span>
      <span class={styles.label}>{label}</span>
    </button>
  );
}

interface ToggleProps { icon: string; label: string; title?: string; value: boolean; onToggle: () => void }
function Toggle({ icon, label, onToggle, title, value }: ToggleProps) {
  return (
    <button
      type="button"
      class={`${styles.btn}${value ? ` ${styles.btnActive}` : ''}`}
      onClick={onToggle}
      title={title ?? label}
      aria-pressed={value}
    >
      <span class={`${styles.toggleMark} ${value ? styles.toggleMarkOn : styles.toggleMarkOff}`}>
        {value ? '✓' : '✗'}
      </span>
      <span class={styles.icon}>{icon}</span>
      <span class={styles.label}>{label}</span>
    </button>
  );
}
