/**
 * Sidebar — the sessions rail.
 *
 * Lists previous conversations, lets the student start a new one, switch,
 * search by title, and delete (with a two-step confirmation — deleting is
 * irreversible). The active item is marked with a brand inset bar (see
 * .lws-session-item in index.css); session kinds use SVG glyphs, never emoji.
 */
import { memo, useEffect, useRef, useState } from 'react';
import type { SessionSummary, ChatKind } from '../types';
import { formatSessionStamp } from '../lib/datetime';
import {
  ChatBubbleIcon,
  CalculatorIcon,
  LightbulbIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
} from './IconComponents';

interface SidebarProps {
  sessions: SessionSummary[];
  activeId: number | null;
  loading: boolean;
  onNew: () => void;
  onSelect: (id: number) => void;
  onDelete: (id: number) => void;
}

/** Icon component per session kind. */
function KindIcon({ kind }: { kind: ChatKind }) {
  const cls = 'w-3.5 h-3.5';
  switch (kind) {
    case 'solver':
      return <CalculatorIcon className={cls} />;
    case 'lesson':
      return <LightbulbIcon className={cls} />;
    default:
      return <ChatBubbleIcon className={cls} />;
  }
}

function Sidebar({
  sessions,
  activeId,
  loading,
  onNew,
  onSelect,
  onDelete,
}: SidebarProps) {
  const [query, setQuery] = useState('');
  // The session whose delete button is armed, awaiting a confirming click.
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const confirmTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Disarm the confirmation after a pause so a stray first click can't turn
  // into a surprise delete later.
  useEffect(() => {
    if (confirmDeleteId === null) return;
    confirmTimer.current = setTimeout(() => setConfirmDeleteId(null), 3500);
    return () => {
      if (confirmTimer.current) clearTimeout(confirmTimer.current);
    };
  }, [confirmDeleteId]);

  const q = query.trim().toLowerCase();
  const visible = q
    ? sessions.filter((s) => s.title.toLowerCase().includes(q))
    : sessions;

  return (
    <div className="flex flex-col h-full min-h-0">
      <button onClick={onNew} className="lws-btn lws-btn-primary lws-btn-sm mb-3">
        <PlusIcon width={15} height={15} />
        New Chat
      </button>

      <div className="relative mb-2">
        <span
          className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[color:var(--lws-rail-faint)] pointer-events-none"
          aria-hidden
        >
          <SearchIcon width={14} height={14} />
        </span>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search chats…"
          aria-label="Search conversations"
          className="lws-rail-search"
        />
      </div>

      <span className="lws-rail-label text-[11px] font-bold uppercase tracking-[0.08em] px-2 mb-2">
        Recent Sessions
      </span>

      <div className="lws-scroll space-y-1 overflow-y-auto flex-1 pr-1 min-h-0">
        {loading ? (
          <div className="space-y-3 px-2 py-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="p-3 rounded-lg border border-transparent">
                <span
                  className="lws-skeleton lws-skeleton-row"
                  style={{ width: '70%' }}
                />
                <span
                  className="lws-skeleton lws-skeleton-row"
                  style={{ width: '40%' }}
                />
              </div>
            ))}
          </div>
        ) : visible.length === 0 && q ? (
          <div className="lws-empty">
            <span className="lws-empty-icon" aria-hidden>
              <SearchIcon width={20} height={20} />
            </span>
            <p className="lws-empty-title">No matches</p>
            <p className="lws-empty-hint">
              Nothing titled “{query.trim()}” — try another word.
            </p>
          </div>
        ) : sessions.length === 0 ? (
          <div className="lws-empty">
            <span className="lws-empty-icon" aria-hidden>
              <ChatBubbleIcon width={20} height={20} />
            </span>
            <p className="lws-empty-title">No conversations yet</p>
            <p className="lws-empty-hint">Start one — Sasha is listening.</p>
          </div>
        ) : (
          visible.map((s) => {
            const active = s.id === activeId;
            const armed = confirmDeleteId === s.id;
            return (
              <div
                key={s.id}
                data-active={active}
                className="lws-session-item group flex items-center gap-2 p-2.5 cursor-pointer"
                onClick={() => onSelect(s.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(s.id);
                  }
                }}
                aria-pressed={active}
              >
                <span
                  className="lws-rail-icon flex items-center justify-center w-7 h-7 rounded-lg shrink-0 border"
                  aria-hidden
                >
                  <KindIcon kind={s.kind} />
                </span>
                <span className="min-w-0 flex-grow">
                  <span
                    className="lws-rail-title text-[13px] font-bold truncate block leading-tight"
                    title={s.title}
                  >
                    {s.title}
                  </span>
                  <span className="lws-rail-meta text-[11px] block mt-0.5 capitalize">
                    {s.kind} · {formatSessionStamp(s.updatedAt)}
                  </span>
                </span>
                {/* Two-step delete: the first click arms (visible to keyboard
                    and touch, not hover-only), the second confirms. */}
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (armed) {
                      setConfirmDeleteId(null);
                      onDelete(s.id);
                    } else {
                      setConfirmDeleteId(s.id);
                    }
                  }}
                  aria-label={
                    armed
                      ? `Confirm delete: ${s.title}`
                      : `Delete conversation: ${s.title}`
                  }
                  title={armed ? 'Click again to delete' : 'Delete'}
                  className={`flex items-center justify-center gap-1 h-8 rounded-lg text-xs font-bold transition-all ${
                    armed
                      ? 'lws-rail-del-armed w-auto px-2 border'
                      : 'lws-rail-del w-8 focus-visible:opacity-100 opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {armed ? 'Delete?' : <TrashIcon width={14} height={14} />}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

/** Memoised: the rail only re-renders when its props change (sessions,
 *  active id, loading) — not on every parent render tick. */
export default memo(Sidebar);
