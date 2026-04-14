export interface TimeConfig {
  dayNames: string[];
  daysPerWeek: number;
  hoursPerDay: number;
  minutesPerHour: number;
  monthNames: string[];
  monthsPerYear: number;
  secondsPerMinute: number;
  secondsPerTurn: number;
  startYear: number;
  weeksPerMonth: number;
}

export const DEFAULT_TIME_CONFIG: TimeConfig = {
  dayNames: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  daysPerWeek: 7,
  hoursPerDay: 24,
  minutesPerHour: 60,
  monthsPerYear: 12,
  secondsPerMinute: 60,
  secondsPerTurn: 600,
  startYear: 1,
  weeksPerMonth: 4,
  monthNames: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
};
