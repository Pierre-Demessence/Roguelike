export interface Message {
  text: string;
  color: string;
  count: number;
}

export class MessageLog {
  messages: Message[] = [];
  private maxMessages: number;

  constructor(maxMessages = 200) {
    this.maxMessages = maxMessages;
  }

  add(text: string, color = '#ccc'): void {
    const last = this.messages[this.messages.length - 1];
    if (last && last.text === text && last.color === color) {
      last.count++;
      return;
    }
    this.messages.push({ text, color, count: 1 });
    if (this.messages.length > this.maxMessages) {
      this.messages.shift();
    }
  }

  getRecent(count: number): Message[] {
    return this.messages.slice(-count);
  }
}
