import { expect, it } from 'vitest';
import { dateLabel, initials, percentageLabel, shortDate } from './format';

it('keeps zero wins distinct from no recorded matches', () => {
  expect(percentageLabel(null)).toBe('No matches'); expect(percentageLabel(0)).toBe('0%'); expect(percentageLabel(66.67)).toBe('66.67%');
});
it('formats UTC dates and synthetic player initials consistently', () => {
  expect(dateLabel('2026-10-02')).toBe('Oct 2, 2026'); expect(shortDate('2026-10-02')).toBe('Oct 2'); expect(initials(' Maya Rowan ')).toBe('MR');
});
