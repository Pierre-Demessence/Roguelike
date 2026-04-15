import type { SavedLogData } from '@/persistence/save-load';

import {
  asArray,
  asNumber,
  asObject,
  asString,

} from '@/persistence/save-load';

export type LogCategory
  = | 'combat'
    | 'loot'
    | 'discovery'
    | 'system'
    | 'dialogue'
    | 'status'
    | 'environment';

export type LogImportance = 'minor' | 'normal' | 'important' | 'critical';

export interface Message {
  id: number;
  category: LogCategory;
  color: string;
  count: number;
  detail?: string;
  importance: LogImportance;
  text: string;
  turn: number;
}

export interface AddMessageOptions {
  category?: LogCategory;
  color?: string;
  detail?: string;
  importance?: LogImportance;
}

export class MessageLog {
  dirty = false;
  private maxMessages: number;
  messages: Message[] = [];
  private nextId = 0;
  turn = 0;

  constructor(maxMessages = 200) {
    this.maxMessages = maxMessages;
  }

  /** Append a message, collapsing consecutive identical messages on the same turn into a count. */
  add(text: string, opts: AddMessageOptions = {}): void {
    const {
      category = 'system',
      color = '#ccc',
      detail,
      importance = 'normal',
    } = opts;

    const last = this.messages.at(-1);
    if (last && last.text === text && last.category === category && last.turn === this.turn) {
      last.count++;
      this.dirty = true;
      return;
    }

    this.messages.push({ id: this.nextId++, category, color, count: 1, detail, importance, text, turn: this.turn });
    if (this.messages.length > this.maxMessages) {
      this.messages.shift();
    }
    this.dirty = true;
  }

  static fromJSON(data: SavedLogData): MessageLog {
    const source = asObject(data, 'Log save payload');
    const log = new MessageLog(asNumber(source.maxMessages, 'Log.maxMessages'));
    log.turn = asNumber(source.turn, 'Log.turn');
    log.messages = asArray(source.messages, 'Log.messages').map((message, index) => parseMessage(message, `Log.messages[${index}]`, log.nextId++));
    log.dirty = true;
    return log;
  }

  getRecent(count: number): Message[] {
    return this.messages.slice(-count);
  }

  toJSON(): SavedLogData {
    return {
      maxMessages: this.maxMessages,
      messages: this.messages.map(message => ({ ...message })),
      turn: this.turn,
    };
  }
}

function parseMessage(value: unknown, label: string, id: number): Message {
  const parsed = asObject(value, label);
  const category = asString(parsed.category, `${label}.category`);
  const importance = asString(parsed.importance, `${label}.importance`);
  return {
    id,
    category: parseLogCategory(category, `${label}.category`),
    color: asString(parsed.color, `${label}.color`),
    count: asNumber(parsed.count, `${label}.count`),
    detail: parsed.detail === undefined ? undefined : asString(parsed.detail, `${label}.detail`),
    importance: parseLogImportance(importance, `${label}.importance`),
    text: asString(parsed.text, `${label}.text`),
    turn: asNumber(parsed.turn, `${label}.turn`),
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
