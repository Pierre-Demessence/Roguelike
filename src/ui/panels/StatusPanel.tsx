import { playerStatus } from '@/ui/store';
import { attributeModifier } from '@/mechanics/dice';

function StatBar({ label, value, max, fillClass }: {
  label: string;
  value: number;
  max: number;
  fillClass: string;
}) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;

  return (
    <div class="stat-bar">
      <div class="stat-bar__label">
        <span class="stat-bar__label-name">{label}</span>
        <span class="stat-bar__label-value">{value}/{max}</span>
      </div>
      <div class="stat-bar__track">
        <div class={`stat-bar__fill ${fillClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function AttrRow({ name, value }: { name: string; value: number }) {
  const mod = attributeModifier(value);
  const sign = mod >= 0 ? '+' : '';
  const modClass = mod < 0 ? 'attr-row__mod attr-row__mod--negative' : 'attr-row__mod';

  return (
    <div class="attr-row">
      <span class="attr-row__name">{name}</span>
      <span class="attr-row__value">
        {value}
        <span class={modClass}> ({sign}{mod})</span>
      </span>
    </div>
  );
}

function EquipSlot({ label, itemName }: { label: string; itemName: string | null }) {
  return (
    <div class="equip-slot">
      <span class="equip-slot__label">{label}</span>
      <span class={itemName ? 'equip-slot__item' : 'equip-slot__item equip-slot__item--empty'}>
        {itemName ?? '---'}
      </span>
    </div>
  );
}

export function StatusPanel() {
  const status = playerStatus.value;
  if (!status) return null;

  return (
    <aside class="status-panel">
      <div class="status-panel__section">
        <StatBar label="HP" value={status.hp} max={status.maxHp} fillClass="stat-bar__fill--hp" />
        <StatBar label="MP" value={status.mp} max={status.maxMp} fillClass="stat-bar__fill--mp" />
      </div>

      <div class="status-panel__section">
        <div class="depth-display">Depth {status.dungeonLevel}</div>
      </div>

      <div class="status-panel__section">
        <div class="status-panel__heading">Attributes</div>
        <AttrRow name="STR" value={status.str} />
        <AttrRow name="DEX" value={status.dex} />
        <AttrRow name="INT" value={status.int} />
      </div>

      <div class="status-panel__section">
        <div class="status-panel__heading">Defense</div>
        <div class="attr-row">
          <span class="attr-row__name">AC</span>
          <span class="attr-row__value">{status.effectiveAc}</span>
        </div>
        <div class="attr-row">
          <span class="attr-row__name">EV</span>
          <span class="attr-row__value">{status.effectiveEv}</span>
        </div>
      </div>

      <div class="status-panel__section">
        <div class="status-panel__heading">Equipment</div>
        <EquipSlot label="Main" itemName={status.equipment.mainHand.name} />
        <EquipSlot label="Off" itemName={status.equipment.offHand.name} />
        <EquipSlot label="Body" itemName={status.equipment.body.name} />
        <EquipSlot label="Head" itemName={status.equipment.head.name} />
        <EquipSlot label="Feet" itemName={status.equipment.feet.name} />
      </div>
    </aside>
  );
}
