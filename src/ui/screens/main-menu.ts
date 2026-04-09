import type { UIScreen } from '../ui-screen';

export interface MainMenuActions {
  onNewGame: () => void;
  onSettings: () => void;
}

export class MainMenuScreen implements UIScreen {
  readonly id = 'main-menu';
  private el: HTMLElement;
  private actions: MainMenuActions;

  constructor(actions: MainMenuActions) {
    this.actions = actions;
    this.el = document.getElementById('main-menu')!;

    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      this.actions.onNewGame();
    });

    document.getElementById('btn-menu-settings')?.addEventListener('click', () => {
      this.actions.onSettings();
    });
  }

  getElement(): HTMLElement {
    return this.el;
  }
}
