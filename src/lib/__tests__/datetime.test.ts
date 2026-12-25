/**
 * Learning-history date/time stamps: the date and time halves format
 * independently, and session stamps combine day label + clock time.
 */
import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDayLabel,
  formatSessionStamp,
  formatTime,
  withinLastWeek,
} from '../datetime';

describe('formatDate / formatTime', () => {
  it('formats the date half as "Mon D, YYYY"', () => {
    expect(formatDate('2026-10-05T14:32:00.000Z')).toMatch(
      /^[A-Z][a-z]{2} \d{1,2}, 2026$/,
    );
  });

  it('formats the time half with hour and minute', () => {
    expect(formatTime('2026-10-05T14:32:00.000Z')).toMatch(/^\d{1,2}:\d{2}\s?(AM|PM)$/);
  });

  it('degrades to an em dash for invalid input', () => {
    expect(formatDate('not-a-date')).toBe('—');
    expect(formatTime('not-a-date')).toBe('—');
  });
});

describe('formatDayLabel / formatSessionStamp', () => {
  it('labels today and yesterday', () => {
    const now = new Date();
    const hoursAgo = (h: number) =>
      new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
    expect(formatDayLabel(hoursAgo(1))).toBe('Today');
    expect(formatDayLabel(hoursAgo(30))).toBe('Yesterday');
  });

  it('combines day label with clock time', () => {
    const stamp = formatSessionStamp(new Date().toISOString());
    expect(stamp.startsWith('Today · ')).toBe(true);
    expect(stamp).toMatch(/\d{1,2}:\d{2}/);
  });
});

describe('withinLastWeek', () => {
  it('accepts fresh timestamps and rejects old ones', () => {
    expect(withinLastWeek(new Date().toISOString())).toBe(true);
    expect(
      withinLastWeek(new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()),
    ).toBe(false);
  });

  it('rejects invalid input', () => {
    expect(withinLastWeek('nope')).toBe(false);
  });
});
