import type { LogCategory } from '@/ui/message-log';
import type { LogEntry } from '@/ui/store';

import { useSignal } from '@preact/signals';
import { useCallback, useEffect, useRef } from 'preact/hooks';

import { FloatingPanel } from '@/ui/components/FloatingPanel';
import {
  filteredLogMessages,
  logFilters,
  logSearchQuery,
  logViewMode,
  toggleLogFilter,
  toggleLogViewMode,
} from '@/ui/store';

const CATEGORY_META: Record<LogCategory, { icon: string; color: string; label: string }> = {
  combat: { color: '#f88', icon: '⚔️', label: 'Combat' },
  dialogue: { color: '#af8', icon: '💬', label: 'Dialogue' },
  discovery: { color: '#8df', icon: '🗺️', label: 'Discovery' },
  environment: { color: '#8a8', icon: '🌿', label: 'Environment' },
  loot: { color: '#fd0', icon: '🎒', label: 'Loot' },
  status: { color: '#da8', icon: '🛡️', label: 'Status' },
  system: { color: '#888', icon: '⚙️', label: 'System' },
};

const ALL_CATEGORIES: LogCategory[] = [
  'combat',
  'loot',
  'system',
  // 'discovery', 'status', 'dialogue', 'environment' — no associated logs yet
];

const IMPORTANCE_CLASS: Record<string, string> = {
  critical: 'msg-log__line--critical',
  important: 'msg-log__line--important',
  minor: 'msg-log__line--minor',
  normal: '',
};

function MessageRow({ detailed, msg }: { msg: LogEntry; detailed: boolean }) {
  const expanded = useSignal(false);
  const meta = CATEGORY_META[msg.category];
  const impClass = IMPORTANCE_CLASS[msg.importance] ?? '';

  const toggle = useCallback(() => {
    if (msg.detail)
      expanded.value = !expanded.value;
  }, [msg.detail]);

  const text = msg.count > 1 ? `${msg.text} (x${msg.count})` : msg.text;

  return (
    <div
      class={`msg-log__line ${impClass} ${msg.detail ? 'msg-log__line--expandable' : ''}`}
      style={{ color: msg.color }}
      onClick={toggle}
    >
      {detailed && <span class="msg-log__icon" title={meta.label}>{meta.icon}</span>}
      <span class="msg-log__text">{text}</span>
      {expanded.value && msg.detail && (
        <div class="msg-log__detail">{msg.detail}</div>
      )}
    </div>
  );
}

function TurnSeparator({ turn }: { turn: number }) {
  return (
    <div class="msg-log__turn-sep">
      — Turn
      {turn}
      {' '}
      —
    </div>
  );
}

export function MessageLogPanel() {
  const messages = filteredLogMessages.value;
  const filters = logFilters.value;
  const search = logSearchQuery.value;
  const viewMode = logViewMode.value;
  const detailed = viewMode === 'detailed';

  const scrollRef = useRef<HTMLDivElement>(null);
  const wasAtBottomRef = useRef(true);
  const showNewBtn = useSignal(false);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el)
      return;
    if (wasAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
      showNewBtn.value = false;
    }
    else {
      showNewBtn.value = true;
    }
  }, [messages]);

  const onScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el)
      return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 30;
    wasAtBottomRef.current = atBottom;
    if (atBottom)
      showNewBtn.value = false;
  }, []);

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
      wasAtBottomRef.current = true;
      showNewBtn.value = false;
    }
  }, []);

  const onSearchInput = useCallback((e: Event) => {
    logSearchQuery.value = (e.target as HTMLInputElement).value;
  }, []);

  const onExport = useCallback(() => {
    const text = messages.map((m) => {
      const prefix = `[T${m.turn}] `;
      const line = m.count > 1 ? `${m.text} (x${m.count})` : m.text;
      return prefix + line;
    }).join('\n');
    navigator.clipboard.writeText(text);
  }, [messages]);

  // Build rows with turn separators
  let lastTurn = -1;
  const rows: preact.ComponentChildren[] = [];
  for (const msg of messages) {
    if (detailed && msg.turn !== lastTurn) {
      rows.push(<TurnSeparator key={`turn-${msg.turn}`} turn={msg.turn} />);
      lastTurn = msg.turn;
    }
    rows.push(<MessageRow key={msg.id} msg={msg} detailed={detailed} />);
  }

  return (
    <FloatingPanel id="message-log" title="Log (l)" minW={260} minH={100}>
      <div class="msg-log__wrapper">
        {/* Toolbar — single row: filter pills | search | buttons */}
        <div class="msg-log__toolbar">
          <div class="msg-log__filters">
            {ALL_CATEGORIES.map((cat) => {
              const meta = CATEGORY_META[cat];
              const active = filters.size === 0 || filters.has(cat);
              return (
                <button
                  key={cat}
                  class={`msg-log__filter-pill ${active ? 'msg-log__filter-pill--active' : ''}`}
                  onClick={() => toggleLogFilter(cat)}
                  title={meta.label}
                  aria-label={`Filter: ${meta.label}`}
                >
                  {meta.icon}
                </button>
              );
            })}
          </div>
          <input
            class="msg-log__search"
            type="text"
            placeholder="Search…"
            value={search}
            onInput={onSearchInput}
          />
          <button
            class="msg-log__action-btn"
            onClick={toggleLogViewMode}
            title={detailed ? 'Compact mode' : 'Detailed mode'}
            aria-label={detailed ? 'Switch to compact mode' : 'Switch to detailed mode'}
          >
            {detailed ? '≡' : '☰'}
          </button>
          <button
            class="msg-log__action-btn"
            onClick={onExport}
            title="Copy log to clipboard"
            aria-label="Copy log to clipboard"
          >
            📋
          </button>
        </div>

        {/* Messages */}
        <div class="msg-log" ref={scrollRef} onScroll={onScroll}>
          {rows}
          {messages.length === 0 && (
            <div class="msg-log__line" style={{ color: '#555' }}>No messages yet.</div>
          )}
        </div>

        {/* New messages button */}
        {showNewBtn.value && (
          <button class="msg-log__new-btn" onClick={scrollToBottom} aria-label="Scroll to new messages">↓ New messages</button>
        )}
      </div>
    </FloatingPanel>
  );
}
