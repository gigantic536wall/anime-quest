import { limitToLast, onValue, push, query, serverTimestamp } from 'firebase/database';
import { MessageCircle, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { dbRef, path } from '../firebase';
import type { ChatMessage } from '../types';

type Tab = 'global' | 'team';

function useMessages(p: string | null): [string, ChatMessage][] {
  const [list, setList] = useState<[string, ChatMessage][]>([]);
  useEffect(() => {
    if (!p) return setList([]);
    return onValue(
      query(dbRef(p), limitToLast(60)),
      (snap) => setList(Object.entries((snap.val() ?? {}) as Record<string, ChatMessage>)),
      () => setList([]),
    );
  }, [p]);
  return list;
}

/** Floating chat: everyone or only your team. Players only; the rules check the sender. */
export function Chat({ uid, name, team, teamName }: { uid: string; name: string; team: string; teamName: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('team');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const p = tab === 'global' ? path.chatGlobal : path.chatTeam(team);
  const messages = useMessages(open ? p : null);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => bottom.current?.scrollIntoView({ block: 'end' }), [messages.length, open]);

  async function send() {
    const t = text.trim().slice(0, 300);
    if (!t) return;
    setText('');
    setError(null);
    try {
      await push(dbRef(p), { uid, name, text: t, at: serverTimestamp() });
    } catch {
      setError('Не отправилось');
    }
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-violet-600 shadow-xl transition hover:bg-violet-500"
        aria-label="Открыть чат"
      >
        <MessageCircle />
      </button>
    );
  }

  return (
    <div className="glass-dark fixed bottom-4 right-4 z-40 flex h-[60vh] w-[min(380px,calc(100vw-2rem))] flex-col rounded-3xl">
      <div className="flex items-center gap-2 border-b border-white/10 p-3">
        {(['team', 'global'] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-3 py-1.5 text-sm font-semibold ${tab === t ? 'bg-violet-600' : 'bg-white/5'}`}
          >
            {t === 'team' ? teamName : 'Все'}
          </button>
        ))}
        <button onClick={() => setOpen(false)} className="ml-auto rounded-xl p-1.5 hover:bg-white/10" aria-label="Закрыть чат">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="custom-scrollbar flex-1 overflow-y-auto p-3">
        {messages.length === 0 && <div className="pt-6 text-center text-sm text-white/40">Пока тихо</div>}
        {messages.map(([id, m]) => (
          <div key={id} className={`mb-2 flex flex-col ${m.uid === uid ? 'items-end' : 'items-start'}`}>
            <span className="text-xs text-white/40">{m.name}</span>
            <span className={`max-w-[85%] break-words rounded-2xl px-3 py-1.5 ${m.uid === uid ? 'bg-violet-600' : 'bg-white/10'}`}>{m.text}</span>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      {error && <div className="px-3 text-xs text-rose-300">{error}</div>}
      <form
        className="flex gap-2 border-t border-white/10 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Сообщение"
          className="min-w-0 flex-1 rounded-2xl px-3 py-2"
        />
        <button className="rounded-2xl bg-violet-600 px-3" aria-label="Отправить">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
