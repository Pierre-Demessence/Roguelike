import { describe, expect, it } from 'vitest';

import { formatDice } from './dice';

describe('formatDice', () => {
  describe('dice mode', () => {
    it('formats basic dice expression', () => {
      expect(formatDice(2, 8, 0, 'dice')).toBe('2d8');
    });

    it('formats with positive bonus', () => {
      expect(formatDice(1, 6, 3, 'dice')).toBe('1d6+3');
    });

    it('formats with negative bonus', () => {
      expect(formatDice(1, 6, -2, 'dice')).toBe('1d6-2');
    });

    it('omits bonus when zero', () => {
      expect(formatDice(1, 4, 0, 'dice')).toBe('1d4');
    });
  });

  describe('range mode', () => {
    it('computes min–max for basic dice', () => {
      expect(formatDice(2, 8, 0, 'range')).toBe('2\u201316');
    });

    it('computes min–max with positive bonus', () => {
      expect(formatDice(2, 8, 1, 'range')).toBe('3\u201317');
    });

    it('computes min–max with negative bonus', () => {
      expect(formatDice(1, 6, -1, 'range')).toBe('0\u20135');
    });

    it('uses en-dash separator', () => {
      const result = formatDice(1, 6, 0, 'range');
      expect(result).toContain('\u2013');
    });
  });
});
