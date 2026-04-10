export type LogCategory =
  | 'combat'
  | 'loot'
  | 'discovery'
  | 'system'
  | 'dialogue'
  | 'status'
  | 'environment';

export type LogImportance = 'minor' | 'normal' | 'important' | 'critical';

export interface Message {
  text: string;
  color: string;
  count: number;
  turn: number;
  category: LogCategory;
  importance: LogImportance;
  detail?: string;
}

export interface AddMessageOptions {
  color?: string;
  category?: LogCategory;
  importance?: LogImportance;
  detail?: string;
}

export class MessageLog {
  messages: Message[] = [];
  turn = 0;
  private maxMessages: number;

  constructor(maxMessages = 200) {
    this.maxMessages = maxMessages;
  }

  add(text: string, opts: AddMessageOptions = {}): void {
    const {
      color = '#ccc',
      category = 'system',
      importance = 'normal',
      detail,
    } = opts;

    const last = this.messages[this.messages.length - 1];
    if (last && last.text === text && last.category === category && last.turn === this.turn) {
      last.count++;
      return;
    }

    this.messages.push({ text, color, count: 1, turn: this.turn, category, importance, detail });
    if (this.messages.length > this.maxMessages) {
      this.messages.shift();
    }
  }

  getRecent(count: number): Message[] {
    return this.messages.slice(-count);
  }
}
