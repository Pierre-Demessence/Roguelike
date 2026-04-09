import type { UIScreen } from '../ui-screen';

export interface PauseMenuActions {
  onResume: () => void;
  onSettings: () => void;
  onQuit: () => void;
}

export class PauseMenuScreen implements UIScreen {
  readonly id = 'pause-menu';
  private el: HTMLElement;
  private actions: PauseMenuActions;

  constructor(actions: PauseMenuActions) {
    this.actions = actions;
    this.el = document.getElementById('pause-menu')!;

    document.getElementById('btn-resume')?.addEventListener('click', () => {
      this.actions.onResume();
    });

    document.getElementById('btn-pause-settings')?.addEventListener('click', () => {
      this.actions.onSettings();
    });

    document.getElementById('btn-quit')?.addEventListener('click', () => {
      this.actions.onQuit();
    });
  }

  getElement(): HTMLElement {
    return this.el;
  }
}
