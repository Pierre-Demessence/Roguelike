import type { UIScreen } from '../ui-screen';

export interface SettingsActions {
  onBack: () => void;
  onToggleRenderer: (type: 'ascii' | 'tiles') => void;
  getRendererType: () => 'ascii' | 'tiles';
}

export class SettingsScreen implements UIScreen {
  readonly id = 'settings-screen';
  private el: HTMLElement;
  private asciiBtn: HTMLElement | null;
  private tilesBtn: HTMLElement | null;
  private actions: SettingsActions;

  constructor(actions: SettingsActions) {
    this.actions = actions;
    this.el = document.getElementById('settings-screen')!;
    this.asciiBtn = document.getElementById('btn-renderer-ascii');
    this.tilesBtn = document.getElementById('btn-renderer-tiles');

    this.asciiBtn?.addEventListener('click', () => {
      this.actions.onToggleRenderer('ascii');
      this.updateButtons();
    });

    this.tilesBtn?.addEventListener('click', () => {
      this.actions.onToggleRenderer('tiles');
      this.updateButtons();
    });

    document.getElementById('btn-settings-back')?.addEventListener('click', () => {
      this.actions.onBack();
    });
  }

  getElement(): HTMLElement {
    return this.el;
  }

  onShow(): void {
    this.updateButtons();
  }

  private updateButtons(): void {
    const current = this.actions.getRendererType();
    this.asciiBtn?.classList.toggle('toggle-btn--active', current === 'ascii');
    this.tilesBtn?.classList.toggle('toggle-btn--active', current === 'tiles');
  }
}
