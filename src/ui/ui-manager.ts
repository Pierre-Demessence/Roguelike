import type { UIScreen } from './ui-screen';

export class UIManager {
  private registry = new Map<string, UIScreen>();
  private stack: string[] = [];

  register(screen: UIScreen): void {
    this.registry.set(screen.id, screen);
    screen.getElement().setAttribute('hidden', '');
  }

  push(id: string, data?: Record<string, unknown>): void {
    if (this.peek() === id) return;
    const screen = this.getScreen(id);
    const current = this.peekScreen();
    if (current) {
      current.getElement().setAttribute('hidden', '');
    }
    this.stack.push(id);
    screen.getElement().removeAttribute('hidden');
    screen.onShow?.(data);
  }

  pop(): string | undefined {
    const id = this.stack.pop();
    if (!id) return undefined;

    const screen = this.getScreen(id);
    screen.onHide?.();
    screen.getElement().setAttribute('hidden', '');

    const previous = this.peekScreen();
    if (previous) {
      previous.getElement().removeAttribute('hidden');
    }

    return id;
  }

  replace(id: string, data?: Record<string, unknown>): void {
    const oldId = this.stack.pop();
    if (oldId) {
      const old = this.getScreen(oldId);
      old.onHide?.();
      old.getElement().setAttribute('hidden', '');
    }
    this.stack.push(id);
    const screen = this.getScreen(id);
    screen.getElement().removeAttribute('hidden');
    screen.onShow?.(data);
  }

  popAll(): void {
    while (this.stack.length > 0) {
      this.pop();
    }
  }

  peek(): string | undefined {
    return this.stack.at(-1);
  }

  isOpen(id: string): boolean {
    return this.stack.includes(id);
  }

  private peekScreen(): UIScreen | undefined {
    const id = this.peek();
    return id ? this.registry.get(id) : undefined;
  }

  private getScreen(id: string): UIScreen {
    const screen = this.registry.get(id);
    if (!screen) throw new Error(`UIManager: screen "${id}" not registered`);
    return screen;
  }
}
