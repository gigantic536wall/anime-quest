import { describe, expect, it } from 'vitest';
import type { Answer, PackRound } from '../types';
import { betCap, scoreQuestion } from './scoring';
import { matchesAnswer } from './text';

const ans = (value: string, at = 0): Answer => ({ value, by: 'u', name: 'n', at });

function round(type: PackRound['type'], extra: Partial<PackRound> = {}): PackRound {
  return { id: 'r', title: 'R', description: 'd', type, questions: [], ...extra };
}

describe('matchesAnswer', () => {
  it('ignores case, ё and punctuation', () => {
    expect(matchesAnswer('унесенные призраками!', ['Унесённые призраками'])).toBe(true);
  });
  it('tolerates a typo in long answers only', () => {
    expect(matchesAnswer('Кальсифер', ['Кальцифер'])).toBe(true);
    expect(matchesAnswer('Рюг', ['Рюк'])).toBe(false);
  });
  it('rejects an empty answer', () => {
    expect(matchesAnswer('  ', ['Рюк'])).toBe(false);
  });
});

describe('scoreQuestion', () => {
  const teams = ['t1', 't2', 't3'];

  it('choice: correct gets points, wrong gets penalty, silence gets nothing', () => {
    const r = scoreQuestion(round('choice', { points: 1, penalty: 1 }), { answer: 'B', options: ['A', 'B'], correct: 1 }, {
      teams,
      answers: { t1: ans('1'), t2: ans('0') },
      judge: {},
    });
    expect([r.t1.points, r.t2.points, r.t3.points]).toEqual([1, -1, 0]);
  });

  it('number closest: ties share the win, exact hit gets a bonus', () => {
    const r = scoreQuestion(round('number', { points: 2 }), { answer: '100', number: 100 }, {
      teams,
      answers: { t1: ans('90'), t2: ans('110'), t3: ans('150') },
      judge: {},
    });
    expect([r.t1.points, r.t2.points, r.t3.points]).toEqual([2, 2, 0]);
    const exact = scoreQuestion(round('number', { points: 2 }), { answer: '100', number: 100 }, {
      teams,
      answers: { t1: ans('100') },
      judge: {},
    });
    expect(exact.t1.points).toBe(3);
  });

  it('order: uses the shuffle to map displayed items back', () => {
    // Displayed: [C, A, B] → shuffle = [2, 0, 1]. Correct pick: A(1), B(2), C(0).
    const q = { answer: '', items: ['A', 'B', 'C'] };
    const r = scoreQuestion(round('order', { points: 3 }), q, {
      teams,
      answers: { t1: ans('1,2,0'), t2: ans('0,1,2') },
      judge: {},
      shuffle: [2, 0, 1],
    });
    expect(r.t1.points).toBe(3);
    expect(r.t2.correct).toBe(false);
  });

  it('clues: points depend on how many clues were out', () => {
    const q = { answer: 'Гинтама', clues: [] };
    const r = scoreQuestion(round('clues', { penalty: 1 }), q, {
      teams,
      answers: { t1: ans('гинтама', 5), t2: ans('Gintama', 25), t3: ans('Наруто', 30) },
      judge: {},
      clueTimes: [0, 10, 20, 28],
    });
    expect(r.t1.points).toBe(4);
    expect(r.t2.correct).toBe(null); // not in accept → waits for the admin
    expect(r.t3.correct).toBe(null);
    const judged = scoreQuestion(round('clues', { penalty: 1 }), q, {
      teams,
      answers: { t2: ans('Gintama', 25), t3: ans('Наруто', 30) },
      judge: { t2: { correct: true }, t3: { correct: false } },
      clueTimes: [0, 10, 20, 28],
    });
    expect(judged.t2.points).toBe(2);
    expect(judged.t3.points).toBe(-1);
  });

  it('akinator: fewer questions — more points', () => {
    const r = scoreQuestion(round('akinator'), { answer: 'Твоё имя', accept: ['Your Name'] }, {
      teams,
      answers: { t1: ans('your name', 100), t2: ans('твое имя', 100) },
      judge: {},
      askedTimes: { t1: [10], t2: [10, 20, 30, 40, 50] },
    });
    expect(r.t1.points).toBe(5);
    expect(r.t2.points).toBe(3);
  });

  it('bet: capped, wins or loses the bet, missing answer loses', () => {
    const r = scoreQuestion(round('bet'), { answer: 'Рюк', topic: 't' }, {
      teams,
      answers: { t1: ans('Рюк'), t2: ans('Лайт') },
      judge: { t2: { correct: false } },
      bets: { t1: 50, t2: 4, t3: 2 },
      scores: { t1: 10, t2: 6, t3: -5 },
    });
    expect(r.t1.points).toBe(10);
    expect(r.t2.points).toBe(-4);
    expect(r.t3.points).toBe(-2);
    expect(betCap(-5)).toBe(3);
  });

  it('warm-up round gives no points', () => {
    const r = scoreQuestion(round('choice', { scored: false }), { answer: 'A', options: ['A', 'B'], correct: 0 }, {
      teams,
      answers: { t1: ans('0') },
      judge: {},
    });
    expect(r.t1).toMatchObject({ correct: true, points: 0 });
  });
});
