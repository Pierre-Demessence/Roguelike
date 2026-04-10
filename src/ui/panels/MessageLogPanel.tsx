import { logMessages } from '@/ui/store';
import { FloatingPanel } from '@/ui/components/FloatingPanel';
import { useRef, useEffect } from 'preact/hooks';

export function MessageLogPanel() {
  const messages = logMessages.value;
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  return (
    <FloatingPanel id="message-log" title="Log (l)" minW={200} minH={60}>
      <div class="msg-log" ref={scrollRef}>
        {messages.map((msg) => (
          <div key={msg.id} class="msg-log__line" style={{ color: msg.color }}>
            {msg.count > 1 ? `${msg.text} (x${msg.count})` : msg.text}
          </div>
        ))}
        {messages.length === 0 && (
          <div class="msg-log__line" style={{ color: '#555' }}>No messages yet.</div>
        )}
      </div>
    </FloatingPanel>
  );
}
