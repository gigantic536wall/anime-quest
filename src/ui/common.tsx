import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { LiveState } from '../types';

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`glass rounded-3xl p-5 sm:p-6 ${className}`}>{children}</div>;
}

type Variant = 'primary' | 'ghost' | 'danger' | 'success';
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-violet-600 hover:bg-violet-500 text-white',
  ghost: 'bg-white/5 hover:bg-white/10 text-white border border-white/10',
  danger: 'bg-rose-600/80 hover:bg-rose-500 text-white',
  success: 'bg-emerald-600 hover:bg-emerald-500 text-white',
};

export function Button({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`rounded-2xl px-4 py-2.5 font-semibold transition active:scale-95 disabled:opacity-40 disabled:pointer-events-none ${VARIANTS[variant]} ${className}`}
    />
  );
}

export function TeamDot({ color }: { color: string }) {
  return <span className="inline-block h-3 w-3 shrink-0 rounded-full" style={{ background: color }} />;
}

/** Remaining ms of the running question timer. */
export function remainingMs(state: LiveState, now: number): number {
  if (state.phase !== 'question') return 0;
  const elapsed = state.paused ? state.pausedElapsed : now - state.startedAt;
  return Math.max(0, state.duration - elapsed);
}

export function pauseRemainingMs(state: LiveState, now: number): number | null {
  if (state.phase !== 'pause' || state.pauseEndsAt === null) return null;
  return state.paused ? state.pausedElapsed : Math.max(0, state.pauseEndsAt - now);
}

export function TimerBar({ state, now }: { state: LiveState; now: number }) {
  const left = remainingMs(state, now);
  const ratio = state.duration > 0 ? left / state.duration : 0;
  const color = ratio > 0.5 ? 'bg-emerald-400' : ratio > 0.2 ? 'bg-amber-400' : 'bg-rose-500';
  return (
    <div className="flex items-center gap-3">
      <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full ${color} transition-[width] duration-200 ease-linear`} style={{ width: `${ratio * 100}%` }} />
      </div>
      <span className={`w-14 text-right font-mono text-xl font-bold tabular-nums ${ratio <= 0.2 ? 'text-rose-400' : ''}`}>
        {Math.ceil(left / 1000)}
      </span>
    </div>
  );
}

export function mediaUrl(src: string): string {
  if (/^(https?:)?\/\//.test(src) || src.startsWith('data:')) return src;
  return `${import.meta.env.BASE_URL}media/${src.replace(/^\/+/, '')}`;
}

export function Media({ image, audio, video }: { image?: string; audio?: string; video?: string }) {
  if (!image && !audio && !video) return null;
  return (
    <div className="flex flex-col items-center gap-3">
      {image && <img src={mediaUrl(image)} alt="" className="max-h-[45vh] rounded-2xl object-contain shadow-xl" />}
      {video && <video src={mediaUrl(video)} controls autoPlay playsInline className="max-h-[45vh] rounded-2xl" />}
      {audio && <audio src={mediaUrl(audio)} controls autoPlay className="w-full max-w-md" />}
    </div>
  );
}

export function Screen({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 px-4 py-6">{children}</div>;
}

export function Centered({ children }: { children: ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-4">{children}</div>;
}

export function Spinner({ label = 'Загрузка…' }: { label?: string }) {
  return (
    <Centered>
      <div className="flex items-center gap-3 text-white/70">
        <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        {label}
      </div>
    </Centered>
  );
}

export const TYPE_LABEL: Record<string, string> = {
  text: 'Свободный ответ',
  choice: 'Выбор варианта',
  number: 'Число',
  order: 'Расставить по порядку',
  clues: 'Подсказки',
  akinator: 'Акинатор',
  bet: 'Ставки',
};
