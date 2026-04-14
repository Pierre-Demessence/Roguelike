import type { TimeConfig } from '@/config/time';

import { describe, expect, it } from 'vitest';

import { DEFAULT_TIME_CONFIG } from '@/config/time';

import { formatGameTime, secondsToGameDate } from './game-time';

describe('secondsToGameDate', () => {
  it('returns start of time for 0 seconds', () => {
    const d = secondsToGameDate(0, DEFAULT_TIME_CONFIG);
    expect(d).toEqual({
      dayOfMonth: 1,
      dayOfWeek: 0,
      hour: 0,
      minute: 0,
      month: 0,
      second: 0,
      year: 1,
    });
  });

  it('advances minutes correctly', () => {
    const seconds = 600;
    const d = secondsToGameDate(seconds, DEFAULT_TIME_CONFIG);
    expect(d.minute).toBe(10);
    expect(d.hour).toBe(0);
  });

  it('advances hours correctly', () => {
    const seconds = 3600;
    const d = secondsToGameDate(seconds, DEFAULT_TIME_CONFIG);
    expect(d.hour).toBe(1);
    expect(d.minute).toBe(0);
  });

  it('advances days correctly', () => {
    const secondsPerDay = 60 * 60 * 24;
    const d = secondsToGameDate(secondsPerDay, DEFAULT_TIME_CONFIG);
    expect(d.dayOfMonth).toBe(2);
    expect(d.dayOfWeek).toBe(1);
    expect(d.hour).toBe(0);
  });

  it('wraps weeks correctly', () => {
    const secondsPerDay = 60 * 60 * 24;
    const d = secondsToGameDate(secondsPerDay * 7, DEFAULT_TIME_CONFIG);
    expect(d.dayOfWeek).toBe(0);
    expect(d.dayOfMonth).toBe(8);
  });

  it('advances months correctly', () => {
    const secondsPerDay = 60 * 60 * 24;
    const daysPerMonth = 7 * 4;
    const d = secondsToGameDate(secondsPerDay * daysPerMonth, DEFAULT_TIME_CONFIG);
    expect(d.month).toBe(1);
    expect(d.dayOfMonth).toBe(1);
  });

  it('advances years correctly', () => {
    const secondsPerDay = 60 * 60 * 24;
    const daysPerYear = 7 * 4 * 12;
    const d = secondsToGameDate(secondsPerDay * daysPerYear, DEFAULT_TIME_CONFIG);
    expect(d.year).toBe(2);
    expect(d.month).toBe(0);
    expect(d.dayOfMonth).toBe(1);
  });

  it('handles partial day with time', () => {
    const seconds = 60 * 60 * 14 + 60 * 30 + 45;
    const d = secondsToGameDate(seconds, DEFAULT_TIME_CONFIG);
    expect(d.hour).toBe(14);
    expect(d.minute).toBe(30);
    expect(d.second).toBe(45);
    expect(d.dayOfMonth).toBe(1);
  });

  it('handles negative seconds as 0', () => {
    const d = secondsToGameDate(-100, DEFAULT_TIME_CONFIG);
    expect(d).toEqual(secondsToGameDate(0, DEFAULT_TIME_CONFIG));
  });

  it('works with custom config', () => {
    const custom: TimeConfig = {
      dayNames: ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon'],
      daysPerWeek: 5,
      hoursPerDay: 10,
      minutesPerHour: 10,
      monthNames: ['Spring', 'Summer', 'Autumn', 'Winter'],
      monthsPerYear: 4,
      secondsPerMinute: 100,
      secondsPerTurn: 100,
      startYear: 500,
      weeksPerMonth: 2,
    };
    const secondsPerDay = 100 * 10 * 10;
    const daysPerMonth = 5 * 2;
    const d = secondsToGameDate(secondsPerDay * daysPerMonth + 500, custom);
    expect(d.year).toBe(500);
    expect(d.month).toBe(1);
    expect(d.dayOfMonth).toBe(1);
    expect(d.minute).toBe(5);
  });
});

describe('formatGameTime', () => {
  it('formats start of time', () => {
    const s = formatGameTime(0, DEFAULT_TIME_CONFIG);
    expect(s).toBe('Monday, January 1, Y1 — 00:00');
  });

  it('formats a specific time', () => {
    const seconds = 60 * 60 * 14 + 60 * 5;
    const s = formatGameTime(seconds, DEFAULT_TIME_CONFIG);
    expect(s).toBe('Monday, January 1, Y1 — 14:05');
  });

  it('formats day 2 correctly', () => {
    const secondsPerDay = 60 * 60 * 24;
    const s = formatGameTime(secondsPerDay, DEFAULT_TIME_CONFIG);
    expect(s).toBe('Tuesday, January 2, Y1 — 00:00');
  });

  it('uses custom day/month names', () => {
    const custom: TimeConfig = {
      ...DEFAULT_TIME_CONFIG,
      dayNames: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'],
      monthNames: [
        'Janvier',
        'Février',
        'Mars',
        'Avril',
        'Mai',
        'Juin',
        'Juillet',
        'Août',
        'Septembre',
        'Octobre',
        'Novembre',
        'Décembre',
      ],
    };
    const s = formatGameTime(0, custom);
    expect(s).toBe('Lundi, Janvier 1, Y1 — 00:00');
  });
});
