import { serverTimestamp, set } from 'firebase/database';
import { ArrowDown, ArrowUp, Lock } from 'lucide-react';
import { useState } from 'react';
import { dbRef, path } from '../firebase';
import { useVal } from '../hooks';
import { displayValue } from '../lib/scoring';
import type { AkinatorQuestion, Answer, PublicQuestion } from '../types';
import { Button } from '../ui/common';

export interface Me {
  uid: string;
  name: string;
  team: string;
}

const REJECTED = 'Ответ не принят: время вышло, пауза или команда уже ответила.';

async function sendAnswer(qKey: string, me: Me, value: string): Promise<string | null> {
  try {
    await set(dbRef(path.answer(qKey, me.team)), { value, by: me.uid, name: me.name, at: serverTimestamp() });
    return null;
  } catch {
    return REJECTED;
  }
}

/** Team's locked answer. The first answer of any team member counts and can't be changed. */
export function LockedAnswer({ answer, question, me }: { answer: Answer; question: PublicQuestion; me: Me }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-emerald-500/15 px-4 py-3 ring-1 ring-emerald-400/40">
      <Lock className="h-5 w-5 shrink-0 text-emerald-300" />
      <div className="min-w-0">
        <div className="text-sm text-white/60">
          Ответ команды {answer.by === me.uid ? '(ваш)' : `от ${answer.name}`} · изменить нельзя
        </div>
        <div className="break-words text-lg font-semibold">{displayValue(question.type, answer.value, question.options, question.items)}</div>
      </div>
    </div>
  );
}

function useSubmit(qKey: string, me: Me) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(value: string) {
    setBusy(true);
    setError(null);
    setError(await sendAnswer(qKey, me, value));
    setBusy(false);
  }
  return { busy, error, submit };
}

export function TextAnswer({ qKey, me, disabled, placeholder = 'Ваш ответ' }: { qKey: string; me: Me; disabled: boolean; placeholder?: string }) {
  const [value, setValue] = useState('');
  const [confirm, setConfirm] = useState(false);
  const { busy, error, submit } = useSubmit(qKey, me);
  const v = value.trim();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (v) setConfirm(true);
      }}
    >
      <input
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          setConfirm(false);
        }}
        maxLength={200}
        disabled={disabled || busy}
        placeholder={placeholder}
        className="answer-input"
        autoComplete="off"
      />
      {confirm ? (
        <div className="flex gap-2">
          <Button type="button" variant="success" className="flex-1" disabled={disabled || busy} onClick={() => submit(v)}>
            Да, отправить «{v}»
          </Button>
          <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>
            Отмена
          </Button>
        </div>
      ) : (
        <Button disabled={disabled || busy || !v}>Ответить</Button>
      )}
      <p className="text-center text-xs text-white/40">Засчитывается первый ответ команды — подумайте, прежде чем отправлять.</p>
      {error && <p className="text-center text-sm text-rose-300">{error}</p>}
    </form>
  );
}

export function ChoiceAnswer({ qKey, me, disabled, options }: { qKey: string; me: Me; disabled: boolean; options: string[] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const { busy, error, submit } = useSubmit(qKey, me);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o, i) => (
          <button
            key={i}
            disabled={disabled || busy}
            onClick={() => setPicked(i)}
            className={`rounded-2xl px-4 py-4 text-left text-lg font-semibold transition ${
              picked === i ? 'bg-violet-600 ring-2 ring-violet-300' : 'bg-white/5 hover:bg-white/10'
            } disabled:opacity-50`}
          >
            {o}
          </button>
        ))}
      </div>
      <Button disabled={disabled || busy || picked === null} onClick={() => picked !== null && submit(String(picked))}>
        Ответить
      </Button>
      {error && <p className="text-center text-sm text-rose-300">{error}</p>}
    </div>
  );
}

export function NumberAnswer({ qKey, me, disabled }: { qKey: string; me: Me; disabled: boolean }) {
  const [value, setValue] = useState('');
  const { busy, error, submit } = useSubmit(qKey, me);
  const n = Number(value.replace(',', '.'));
  const valid = value.trim() !== '' && Number.isFinite(n);
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) void submit(String(n));
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="decimal"
        disabled={disabled || busy}
        placeholder="Число"
        className="answer-input font-mono"
      />
      <Button disabled={disabled || busy || !valid}>Ответить числом {valid ? n : ''}</Button>
      {error && <p className="text-center text-sm text-rose-300">{error}</p>}
    </form>
  );
}

export function OrderAnswer({ qKey, me, disabled, items }: { qKey: string; me: Me; disabled: boolean; items: string[] }) {
  const [order, setOrder] = useState(() => items.map((_, i) => i));
  const { busy, error, submit } = useSubmit(qKey, me);
  function move(pos: number, dir: -1 | 1) {
    const next = [...order];
    const target = pos + dir;
    if (target < 0 || target >= next.length) return;
    [next[pos], next[target]] = [next[target], next[pos]];
    setOrder(next);
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-white/60">Сверху — самое раннее. Двигайте стрелками.</p>
      {order.map((itemIdx, pos) => (
        <div key={itemIdx} className="flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-2">
          <span className="w-6 text-center font-bold text-white/50">{pos + 1}</span>
          <span className="flex-1 font-semibold">{items[itemIdx]}</span>
          <button className="rounded-xl p-2 hover:bg-white/10 disabled:opacity-30" disabled={disabled || pos === 0} onClick={() => move(pos, -1)} aria-label="Выше">
            <ArrowUp className="h-5 w-5" />
          </button>
          <button
            className="rounded-xl p-2 hover:bg-white/10 disabled:opacity-30"
            disabled={disabled || pos === order.length - 1}
            onClick={() => move(pos, 1)}
            aria-label="Ниже"
          >
            <ArrowDown className="h-5 w-5" />
          </button>
        </div>
      ))}
      <Button disabled={disabled || busy} onClick={() => submit(order.join(','))}>
        Зафиксировать порядок
      </Button>
      {error && <p className="text-center text-sm text-rose-300">{error}</p>}
    </div>
  );
}

export function BetAnswer({ qKey, me, disabled, cap }: { qKey: string; me: Me; disabled: boolean; cap: number }) {
  const bet = useVal<{ value: number; by: string }>(path.bet(qKey, me.team));
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const n = Math.floor(Number(value));
  const valid = value.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= cap;

  if (bet) {
    return (
      <div className="flex items-center gap-3 rounded-2xl bg-amber-500/15 px-4 py-3 ring-1 ring-amber-400/40">
        <Lock className="h-5 w-5 text-amber-300" />
        <span>
          Ставка команды: <b className="text-xl">{bet.value}</b>
        </span>
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!valid) return;
        try {
          await set(dbRef(path.bet(qKey, me.team)), { value: n, by: me.uid, at: serverTimestamp() });
        } catch {
          setError('Ставка не принята: время вышло или команда уже поставила.');
        }
      }}
    >
      <p className="text-center text-white/70">
        Можно поставить от 0 до <b>{cap}</b>. Верный ответ — ставка прибавится, неверный или без ответа — вычтется.
      </p>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        inputMode="numeric"
        disabled={disabled}
        placeholder="Ставка"
        className="answer-input font-mono"
      />
      <Button disabled={disabled || !valid}>Поставить {valid ? n : ''}</Button>
      {error && <p className="text-center text-sm text-rose-300">{error}</p>}
    </form>
  );
}

export function AkinatorPanel({
  qKey,
  me,
  disabled,
  maxQuestions,
  guessed,
}: {
  qKey: string;
  me: Me;
  disabled: boolean;
  maxQuestions: number;
  guessed: boolean;
}) {
  const asked = useVal<Record<string, AkinatorQuestion>>(path.akq(qKey, me.team));
  const replies = useVal<Record<string, string>>(path.aka(qKey, me.team));
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = Object.entries(asked ?? {}).sort((a, b) => a[1].at - b[1].at);
  const left = maxQuestions - list.length;

  async function ask() {
    const t = text.trim();
    if (t.length < 2 || left <= 0) return;
    setError(null);
    try {
      await set(dbRef(`${path.akq(qKey, me.team)}/q${list.length}`), { text: t.slice(0, 200), by: me.uid, name: me.name, at: serverTimestamp() });
      setText('');
    } catch {
      setError('Вопрос не отправлен: возможно, его только что задал напарник — попробуйте ещё раз.');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        {list.map(([id, q]) => (
          <div key={id} className="flex items-start gap-3 rounded-2xl bg-white/5 px-4 py-2">
            <div className="min-w-0 flex-1">
              <div className="text-xs text-white/40">{q.name}</div>
              <div className="break-words">{q.text}</div>
            </div>
            <span className={`shrink-0 rounded-xl px-2 py-1 text-sm font-bold ${replies?.[id] ? 'bg-violet-600' : 'animate-pulse bg-white/10 text-white/50'}`}>
              {replies?.[id] ?? 'думает…'}
            </span>
          </div>
        ))}
      </div>
      {!guessed && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void ask();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            disabled={disabled || left <= 0}
            placeholder={left > 0 ? `Вопрос «да/нет» (осталось ${left})` : 'Вопросы закончились'}
            className="min-w-0 flex-1 rounded-2xl px-4 py-3"
          />
          <Button disabled={disabled || left <= 0 || text.trim().length < 2}>Спросить</Button>
        </form>
      )}
      {error && <p className="text-sm text-rose-300">{error}</p>}
    </div>
  );
}
