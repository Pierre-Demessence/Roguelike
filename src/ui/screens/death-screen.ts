import type { UIScreen } from '../ui-screen';

export interface DeathScreenActions {
  onReturnToMenu: () => void;
}

export class DeathScreen implements UIScreen {
  readonly id = 'death-screen';
  private el: HTMLElement;
  private depthEl: HTMLElement | null;
  private killsEl: HTMLElement | null;
  private actions: DeathScreenActions;

  constructor(actions: DeathScreenActions) {
    this.actions = actions;
    this.el = document.getElementById('death-screen')!;
    this.depthEl = document.getElementById('death-depth');
    this.killsEl = document.getElementById('death-kills');

    document.getElementById('btn-return-menu')?.addEventListener('click', () => {
      this.actions.onReturnToMenu();
    });
  }

  getElement(): HTMLElement {
    return this.el;
  }

  onShow(data?: Record<string, unknown>): void {
    if (this.depthEl && data?.depth != null) {
      this.depthEl.textContent = String(data.depth);
    }
    if (this.killsEl && data?.kills != null) {
      this.killsEl.textContent = String(data.kills);
    }
  }
}
