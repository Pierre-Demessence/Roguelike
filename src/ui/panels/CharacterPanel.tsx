import { attributeModifier } from '@/mechanics/dice';
import { EquipmentGrid } from '@/ui/components/equipment-grid';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { playerStatus } from '@/ui/store';

function AttrRow({ name, value }: { name: string; value: number }) {
  const mod = attributeModifier(value);
  const sign = mod >= 0 ? '+' : '';
  const modClass = mod < 0 ? 'attr-row__mod attr-row__mod--negative' : 'attr-row__mod';

  return (
    <div class="attr-row">
      <span class="attr-row__name">{name}</span>
      <span class="attr-row__value">
        {value}
        <span class={modClass}>
          {' '}
          (
          {sign}
          {mod}
          )
        </span>
      </span>
    </div>
  );
}

export function CharacterPanel() {
  const status = playerStatus.value;
  if (!status)
    return null;

  return (
    <FloatingPanel id="character" title="Character (c)" minW={280} minH={100}>
      <div class="character-panel">
        {status.characterName && (
          <div class="character-panel__name">{status.characterName}</div>
        )}
        <div class="character-panel__body">
          <div class="character-panel__equipment">
            <EquipmentGrid />
          </div>

          <div class="character-panel__stats">
            <div class="character-panel__section">
              <div class="attr-row">
                <span class="attr-row__name">HP</span>
                <span class="attr-row__value">
                  {status.hp}
                  /
                  {status.maxHp}
                </span>
              </div>
              <div class="attr-row">
                <span class="attr-row__name">MP</span>
                <span class="attr-row__value">
                  {status.mp}
                  /
                  {status.maxMp}
                </span>
              </div>
              <div class="attr-row">
                <span class="attr-row__name">Depth</span>
                <span class="attr-row__value">{status.dungeonLevel}</span>
              </div>
            </div>

            <div class="character-panel__section">
              <div class="character-panel__heading">Attributes</div>
              <AttrRow name="STR" value={status.str} />
              <AttrRow name="DEX" value={status.dex} />
              <AttrRow name="INT" value={status.int} />
              <AttrRow name="CON" value={status.con} />
              <AttrRow name="AGI" value={status.agi} />
              <AttrRow name="WIL" value={status.wil} />
              <AttrRow name="PER" value={status.per} />
              <AttrRow name="LCK" value={status.lck} />
            </div>

            <div class="character-panel__section">
              <div class="character-panel__heading">Combat</div>
              <div class="attr-row">
                <span class="attr-row__name">Acc</span>
                <span class="attr-row__value">{status.accuracy}</span>
              </div>
              <div class="attr-row">
                <span class="attr-row__name">Def</span>
                <span class="attr-row__value">{status.defense}</span>
              </div>
              <div class="attr-row">
                <span class="attr-row__name">Armor</span>
                <span class="attr-row__value">{status.totalArmor}</span>
              </div>
              <div class="attr-row">
                <span class="attr-row__name">Crit</span>
                <span class="attr-row__value">
                  {status.critChance.toFixed(1)}
                  %
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </FloatingPanel>
  );
}
