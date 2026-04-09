export interface UIScreen {
  readonly id: string;
  getElement(): HTMLElement;
  onShow?(data?: Record<string, unknown>): void;
  onHide?(): void;
}
