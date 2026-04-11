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

import {
  asArray,
  asNumber,
  asObject,
  asString,
  type SavedLogData,
} from '@/persistence/save-load';

export class MessageLog {
  messages: Message[] = [];
  turn = 0;
  private maxMessages: number;

  constructor(maxMessages = 200) {
    this.maxMessages = maxMessages;
  }

  /** Append a message, collapsing consecutive identical messages on the same turn into a count. */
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

  toJSON(): SavedLogData {
    return {
      messages: this.messages.map(message => ({ ...message })),
      turn: this.turn,
      maxMessages: this.maxMessages,
    };
  }

  static fromJSON(data: SavedLogData): MessageLog {
    const source = asObject(data, 'Log save payload');
    const log = new MessageLog(asNumber(source.maxMessages, 'Log.maxMessages'));
    log.turn = asNumber(source.turn, 'Log.turn');
    log.messages = asArray(source.messages, 'Log.messages').map((message, index) => parseMessage(message, `Log.messages[${index}]`));
    return log;
  }
}

function parseMessage(value: unknown, label: string): Message {
  const parsed = asObject(value, label);
  const category = asString(parsed.category, `${label}.category`);
  const importance = asString(parsed.importance, `${label}.importance`);
  return {
    text: asString(parsed.text, `${label}.text`),
    color: asString(parsed.color, `${label}.color`),
    count: asNumber(parsed.count, `${label}.count`),
    turn: asNumber(parsed.turn, `${label}.turn`),
    category: parseLogCategory(category, `${label}.category`),
    importance: parseLogImportance(importance, `${label}.importance`),
    detail: parsed.detail === undefined ? undefined : asString(parsed.detail, `${label}.detail`),
  };
}

function parseLogCategory(value: string, label: string): LogCategory {
  if (
    value === 'combat'
    || value === 'loot'
    || value === 'discovery'
    || value === 'system'
    || value === 'dialogue'
    || value === 'status'
    || value === 'environment'
  ) {
    return value;
  }

  throw new Error(`${label} is not a supported log category.`);
}

function parseLogImportance(value: string, label: string): LogImportance {
  if (value === 'minor' || value === 'normal' || value === 'important' || value === 'critical') {
    return value;
  }

  throw new Error(`${label} is not a supported log importance.`);
}
