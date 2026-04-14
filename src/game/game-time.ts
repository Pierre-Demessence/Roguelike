import type { TimeConfig } from '@/config/time';

export interface GameDate {
  dayOfMonth: number;
  dayOfWeek: number;
  hour: number;
  minute: number;
  month: number;
  second: number;
  year: number;
}

export function secondsToGameDate(totalSeconds: number, config: TimeConfig): GameDate {
  const clamped = Math.floor(Math.max(0, totalSeconds));
  const secondsPerMinute = config.secondsPerMinute;
  const secondsPerHour = secondsPerMinute * config.minutesPerHour;
  const secondsPerDay = secondsPerHour * config.hoursPerDay;
  const daysPerMonth = config.daysPerWeek * config.weeksPerMonth;
  const daysPerYear = daysPerMonth * config.monthsPerYear;
  const secondsPerYear = secondsPerDay * daysPerYear;
  const secondsPerMonth = secondsPerDay * daysPerMonth;

  let remaining = clamped;

  const yearOffset = Math.floor(remaining / secondsPerYear);
  remaining -= yearOffset * secondsPerYear;

  const monthOffset = Math.floor(remaining / secondsPerMonth);
  remaining -= monthOffset * secondsPerMonth;

  const totalDays = Math.floor(remaining / secondsPerDay);
  remaining -= totalDays * secondsPerDay;

  const hour = Math.floor(remaining / secondsPerHour);
  remaining -= hour * secondsPerHour;

  const minute = Math.floor(remaining / secondsPerMinute);
  remaining -= minute * secondsPerMinute;

  const absoluteDay = Math.floor(clamped / secondsPerDay);

  return {
    dayOfMonth: totalDays + 1,
    dayOfWeek: absoluteDay % config.daysPerWeek,
    hour,
    minute,
    month: monthOffset,
    second: remaining,
    year: config.startYear + yearOffset,
  };
}

export function formatGameTime(totalSeconds: number, config: TimeConfig): string {
  const d = secondsToGameDate(totalSeconds, config);
  const dayName = config.dayNames[d.dayOfWeek] ?? `Day${d.dayOfWeek}`;
  const monthName = config.monthNames[d.month] ?? `Month${d.month}`;
  const time = `${String(d.hour).padStart(2, '0')}:${String(d.minute).padStart(2, '0')}`;
  return `${dayName}, ${monthName} ${d.dayOfMonth}, Y${d.year} — ${time}`;
}
