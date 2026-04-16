import type { TabId } from './shared';

import { useEffect, useState } from 'preact/hooks';

import { FloatingPanel } from '@/ui/components/FloatingPanel';

import { ClassesTab } from './ClassesTab';
import { ConsumablesTab } from './ConsumablesTab';
import styles from './EncyclopediaPanel.module.css';
import { ItemsTab } from './ItemsTab';
import { MaterialsTab } from './MaterialsTab';
import { RacesTab } from './RacesTab';
import { registerNavHandler, TABS } from './shared';

export function EncyclopediaPanel() {
  const [tab, setTab] = useState<TabId>('races');
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    registerNavHandler((newTab, id) => {
      setTab(newTab);
      setSelectedId(id);
    });
    return () => registerNavHandler(null);
  }, []);

  const handleTabClick = (newTab: TabId) => {
    setTab(newTab);
    setSelectedId('');
  };

  return (
    <FloatingPanel id="encyclopedia" title="Encyclopedia (e)" minW={400} minH={300}>
      <div class={styles.root}>
        <div class={styles.tabs}>
          {TABS.map(t => (
            <button
              key={t.id}
              class={`${styles.tab}${t.id === tab ? ` ${styles.tabActive}` : ''}`}
              onClick={() => handleTabClick(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
        {tab === 'races' && <RacesTab selectedId={selectedId} onSelect={setSelectedId} />}
        {tab === 'classes' && <ClassesTab selectedId={selectedId} onSelect={setSelectedId} />}
        {tab === 'items' && <ItemsTab selectedId={selectedId} onSelect={setSelectedId} />}
        {tab === 'materials' && <MaterialsTab selectedId={selectedId} onSelect={setSelectedId} />}
        {tab === 'consumables' && <ConsumablesTab />}
      </div>
    </FloatingPanel>
  );
}
